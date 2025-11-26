import { pool } from '../config/database';
import { redisClient, cacheKeys } from '../config/redis';
import { Attorney, PracticeArea, SeniorityLevel, AvailabilityStatus } from '../types';

export class AttorneyModel {
  static async create(attorney: Omit<Attorney, 'id'>): Promise<Attorney> {
    const query = `
      INSERT INTO attorneys (
        name, email, phone, practice_areas, seniority_level, 
        current_availability, is_on_call, vip_client_relationships,
        billable_rate, max_concurrent_cases, current_case_load, specialization_score
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
      RETURNING *
    `;
    
    const values = [
      attorney.name,
      attorney.email,
      attorney.phone,
      JSON.stringify(attorney.practiceAreas),
      attorney.seniorityLevel,
      attorney.currentAvailability,
      attorney.isOnCall,
      JSON.stringify(attorney.vipClientRelationships),
      attorney.billableRate,
      attorney.maxConcurrentCases,
      attorney.currentCaseLoad,
      JSON.stringify(attorney.specializationScore)
    ];

    try {
      const result = await pool.query(query, values);
      const createdAttorney = result.rows[0];
      
      // Cache the new attorney
      await redisClient.setEx(
        cacheKeys.attorney(createdAttorney.id),
        3600,
        JSON.stringify(createdAttorney)
      );

      return createdAttorney;
    } catch (error) {
      console.error('Error creating attorney:', error);
      throw new Error('Failed to create attorney');
    }
  }

  static async findById(id: string): Promise<Attorney | null> {
    // Try cache first
    const cached = await redisClient.get(cacheKeys.attorney(id));
    if (cached) {
      return JSON.parse(cached);
    }

    const query = 'SELECT * FROM attorneys WHERE id = $1';
    try {
      const result = await pool.query(query, [id]);
      if (result.rows.length === 0) {
        return null;
      }

      const attorney = result.rows[0];
      
      // Cache the result
      await redisClient.setEx(
        cacheKeys.attorney(id),
        3600,
        JSON.stringify(attorney)
      );

      return attorney;
    } catch (error) {
      console.error('Error finding attorney by ID:', error);
      throw new Error('Failed to find attorney');
    }
  }

  static async findByPracticeArea(practiceArea: PracticeArea): Promise<Attorney[]> {
    const query = `
      SELECT * FROM attorneys 
      WHERE practice_areas @> $1::jsonb
      AND current_availability = $2
      ORDER BY seniority_level DESC
    `;
    
    try {
      const result = await pool.query(query, [JSON.stringify([practiceArea]), AvailabilityStatus.AVAILABLE]);
      return result.rows;
    } catch (error) {
      console.error('Error finding attorneys by practice area:', error);
      throw new Error('Failed to find attorneys by practice area');
    }
  }

  static async updateAvailability(id: string, availability: AvailabilityStatus): Promise<void> {
    const query = 'UPDATE attorneys SET current_availability = $1, updated_at = NOW() WHERE id = $2';
    
    try {
      await pool.query(query, [availability, id]);
      
      // Update cache
      const cached = await redisClient.get(cacheKeys.attorney(id));
      if (cached) {
        const attorney = JSON.parse(cached);
        attorney.currentAvailability = availability;
        await redisClient.setEx(
          cacheKeys.attorney(id),
          3600,
          JSON.stringify(attorney)
        );
      }
    } catch (error) {
      console.error('Error updating attorney availability:', error);
      throw new Error('Failed to update attorney availability');
    }
  }

  static async updateCaseLoad(id: string, delta: number): Promise<void> {
    const query = `
      UPDATE attorneys 
      SET current_case_load = current_case_load + $1,
          current_availability = CASE 
            WHEN current_case_load + $1 >= max_concurrent_cases THEN 'busy'
            WHEN current_case_load + $1 < max_concurrent_cases THEN 'available'
            ELSE current_availability
          END,
          updated_at = NOW()
      WHERE id = $2
    `;
    
    try {
      await pool.query(query, [delta, id]);
      
      // Invalidate cache
      await redisClient.del(cacheKeys.attorney(id));
    } catch (error) {
      console.error('Error updating attorney case load:', error);
      throw new Error('Failed to update attorney case load');
    }
  }

  static async getAvailableAttorneys(): Promise<Attorney[]> {
    const query = `
      SELECT * FROM attorneys 
      WHERE current_availability IN ('available', 'busy')
      AND current_case_load < max_concurrent_cases
      ORDER BY 
        CASE seniority_level
          WHEN 'senior_partner' THEN 5
          WHEN 'partner' THEN 4
          WHEN 'senior_associate' THEN 3
          WHEN 'associate' THEN 2
          WHEN 'junior' THEN 1
        END DESC,
        current_case_load ASC
    `;
    
    try {
      const result = await pool.query(query);
      return result.rows;
    } catch (error) {
      console.error('Error getting available attorneys:', error);
      throw new Error('Failed to get available attorneys');
    }
  }

  static async getOnCallAttorneys(): Promise<Attorney[]> {
    const query = `
      SELECT * FROM attorneys 
      WHERE is_on_call = true 
      AND current_availability != 'unavailable'
      ORDER BY seniority_level DESC
    `;
    
    try {
      const result = await pool.query(query);
      return result.rows;
    } catch (error) {
      console.error('Error getting on-call attorneys:', error);
      throw new Error('Failed to get on-call attorneys');
    }
  }

  static async getVipRelationships(attorneyId: string): Promise<string[]> {
    const query = 'SELECT vip_client_relationships FROM attorneys WHERE id = $1';
    
    try {
      const result = await pool.query(query, [attorneyId]);
      return result.rows[0]?.vip_client_relationships || [];
    } catch (error) {
      console.error('Error getting VIP relationships:', error);
      throw new Error('Failed to get VIP relationships');
    }
  }
}
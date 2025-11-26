import { pool } from '../config/database';
import { redisClient } from '../config/redis';
import { Case, CaseStatus, PracticeArea, UrgencyLevel } from '../types';

export class CaseModel {
  static async create(caseData: Omit<Case, 'id' | 'createdAt' | 'updatedAt'>): Promise<Case> {
    const query = `
      INSERT INTO cases (
        caller_id, attorney_id, practice_area, case_type, status,
        urgency, description, conflict_flags
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING *
    `;
    
    const values = [
      caseData.callerId,
      caseData.attorneyId || null,
      caseData.practiceArea,
      caseData.caseType,
      caseData.status,
      caseData.urgency,
      caseData.description,
      JSON.stringify(caseData.conflictFlags || [])
    ];

    try {
      const result = await pool.query(query, values);
      const newCase = result.rows[0];
      
      // Invalidate caller cache
      await redisClient.del(`caller:${caseData.callerId}`);
      
      // Update attorney case load if assigned
      if (caseData.attorneyId) {
        const { AttorneyModel } = await import('./Attorney');
        await AttorneyModel.updateCaseLoad(caseData.attorneyId, 1);
      }
      
      return newCase;
    } catch (error) {
      console.error('Error creating case:', error);
      throw new Error('Failed to create case');
    }
  }

  static async findById(id: string): Promise<Case | null> {
    const query = 'SELECT * FROM cases WHERE id = $1';
    
    try {
      const result = await pool.query(query, [id]);
      return result.rows[0] || null;
    } catch (error) {
      console.error('Error finding case by ID:', error);
      throw new Error('Failed to find case');
    }
  }

  static async findByCallerId(callerId: string): Promise<Case[]> {
    const query = `
      SELECT * FROM cases 
      WHERE caller_id = $1 
      ORDER BY created_at DESC
    `;
    
    try {
      const result = await pool.query(query, [callerId]);
      return result.rows;
    } catch (error) {
      console.error('Error finding cases by caller ID:', error);
      throw new Error('Failed to find cases by caller ID');
    }
  }

  static async findByAttorneyId(attorneyId: string): Promise<Case[]> {
    const query = `
      SELECT * FROM cases 
      WHERE attorney_id = $1 
      ORDER BY created_at DESC
    `;
    
    try {
      const result = await pool.query(query, [attorneyId]);
      return result.rows;
    } catch (error) {
      console.error('Error finding cases by attorney ID:', error);
      throw new Error('Failed to find cases by attorney ID');
    }
  }

  static async findByPracticeArea(practiceArea: PracticeArea): Promise<Case[]> {
    const query = `
      SELECT * FROM cases 
      WHERE practice_area = $1 
      ORDER BY created_at DESC
    `;
    
    try {
      const result = await pool.query(query, [practiceArea]);
      return result.rows;
    } catch (error) {
      console.error('Error finding cases by practice area:', error);
      throw new Error('Failed to find cases by practice area');
    }
  }

  static async findOpenCases(): Promise<Case[]> {
    const query = `
      SELECT * FROM cases 
      WHERE status IN ('open', 'in_progress', 'pending')
      ORDER BY urgency DESC, created_at ASC
    `;
    
    try {
      const result = await pool.query(query);
      return result.rows;
    } catch (error) {
      console.error('Error finding open cases:', error);
      throw new Error('Failed to find open cases');
    }
  }

  static async findUrgentCases(): Promise<Case[]> {
    const query = `
      SELECT * FROM cases 
      WHERE urgency IN ('high', 'emergency')
      AND status IN ('open', 'in_progress')
      ORDER BY urgency DESC, created_at ASC
    `;
    
    try {
      const result = await pool.query(query);
      return result.rows;
    } catch (error) {
      console.error('Error finding urgent cases:', error);
      throw new Error('Failed to find urgent cases');
    }
  }

  static async update(id: string, updates: Partial<Case>): Promise<void> {
    const setClause = [];
    const values = [];
    let paramIndex = 1;

    for (const [key, value] of Object.entries(updates)) {
      if (key === 'id' || key === 'createdAt' || key === 'updatedAt') continue;
      
      if (key === 'conflictFlags') {
        setClause.push('conflict_flags = $' + paramIndex);
        values.push(JSON.stringify(value));
      } else if (key === 'attorneyId') {
        setClause.push('attorney_id = $' + paramIndex);
        
        // Handle case load updates
        const existingCase = await this.findById(id);
        if (existingCase && existingCase.attorneyId !== value) {
          // Remove from old attorney
          if (existingCase.attorneyId) {
            const { AttorneyModel } = await import('./Attorney');
            await AttorneyModel.updateCaseLoad(existingCase.attorneyId, -1);
          }
          // Add to new attorney
          if (value) {
            const { AttorneyModel } = await import('./Attorney');
            await AttorneyModel.updateCaseLoad(value, 1);
          }
        }
        
        values.push(value || null);
      } else {
        setClause.push(`${this.camelToSnake(key)} = $` + paramIndex);
        values.push(value);
      }
      paramIndex++;
    }

    if (setClause.length === 0) return;

    setClause.push('updated_at = NOW()');
    
    // Add closed_at timestamp if case is being closed
    if (updates.status === 'closed' || updates.status === 'archived') {
      setClause.push('closed_at = NOW()');
    }
    
    values.push(id);

    const query = `UPDATE cases SET ${setClause.join(', ')} WHERE id = $${paramIndex}`;
    
    try {
      await pool.query(query, values);
      
      // Invalidate caller cache
      const updatedCase = await this.findById(id);
      if (updatedCase) {
        await redisClient.del(`caller:${updatedCase.caller_id}`);
      }
    } catch (error) {
      console.error('Error updating case:', error);
      throw new Error('Failed to update case');
    }
  }

  static async getSimilarCases(callerId: string, practiceArea: PracticeArea, caseType: string): Promise<Case[]> {
    const query = `
      SELECT * FROM cases 
      WHERE caller_id = $1 
      AND practice_area = $2 
      AND (case_type = $3 OR status = 'closed')
      ORDER BY created_at DESC
      LIMIT 5
    `;
    
    try {
      const result = await pool.query(query, [callerId, practiceArea, caseType]);
      return result.rows;
    } catch (error) {
      console.error('Error finding similar cases:', error);
      throw new Error('Failed to find similar cases');
    }
  }

  static async getCaseStatistics(): Promise<{
    total: number;
    open: number;
    closed: number;
    byPracticeArea: Record<PracticeArea, number>;
    byUrgency: Record<UrgencyLevel, number>;
  }> {
    const queries = [
      'SELECT COUNT(*) as total FROM cases',
      'SELECT COUNT(*) as open FROM cases WHERE status IN (\'open\', \'in_progress\', \'pending\')',
      'SELECT COUNT(*) as closed FROM cases WHERE status = \'closed\'',
      'SELECT practice_area, COUNT(*) as count FROM cases GROUP BY practice_area',
      'SELECT urgency, COUNT(*) as count FROM cases GROUP BY urgency'
    ];

    try {
      const results = await Promise.all(queries.map(query => pool.query(query)));
      
      const total = parseInt(results[0].rows[0].total);
      const open = parseInt(results[1].rows[0].open);
      const closed = parseInt(results[2].rows[0].closed);
      
      const byPracticeArea = results[3].rows.reduce((acc: Record<PracticeArea, number>, row: any) => {
        acc[row.practice_area] = parseInt(row.count);
        return acc;
      }, {} as Record<PracticeArea, number>);
      
      const byUrgency = results[4].rows.reduce((acc: Record<UrgencyLevel, number>, row: any) => {
        acc[row.urgency] = parseInt(row.count);
        return acc;
      }, {} as Record<UrgencyLevel, number>);

      return {
        total,
        open,
        closed,
        byPracticeArea,
        byUrgency
      };
    } catch (error) {
      console.error('Error getting case statistics:', error);
      throw new Error('Failed to get case statistics');
    }
  }

  private static camelToSnake(str: string): string {
    return str.replace(/[A-Z]/g, letter => `_${letter.toLowerCase()}`);
  }
}
import { pool } from '../config/database';
import { redisClient, cacheKeys } from '../config/redis';
import { Caller, Interaction, Case } from '../types';

export class CallerModel {
  static async create(caller: Omit<Caller, 'id' | 'createdAt' | 'updatedAt'>): Promise<Caller> {
    const query = `
      INSERT INTO callers (
        first_name, last_name, email, phone, is_vip, preferred_attorney_id,
        preferences, flags
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING *
    `;
    
    const values = [
      caller.firstName,
      caller.lastName,
      caller.email,
      caller.phone,
      caller.isVip,
      caller.preferredAttorneyId || null,
      JSON.stringify(caller.preferences),
      JSON.stringify(caller.flags)
    ];

    try {
      const result = await pool.query(query, values);
      const createdCaller = result.rows[0];
      
      // Cache the new caller
      await redisClient.setEx(
        cacheKeys.caller(createdCaller.id),
        3600,
        JSON.stringify(createdCaller)
      );

      // If VIP, add to VIP callers set
      if (createdCaller.is_vip) {
        await redisClient.sAdd(cacheKeys.vipCallers(), createdCaller.id);
      }

      return createdCaller;
    } catch (error) {
      console.error('Error creating caller:', error);
      throw new Error('Failed to create caller');
    }
  }

  static async findById(id: string): Promise<Caller | null> {
    // Try cache first
    const cached = await redisClient.get(cacheKeys.caller(id));
    if (cached) {
      return JSON.parse(cached);
    }

    const query = 'SELECT * FROM callers WHERE id = $1';
    try {
      const result = await pool.query(query, [id]);
      if (result.rows.length === 0) {
        return null;
      }

      const caller = result.rows[0];
      
      // Get case history and interactions
      const [caseHistory, interactionTimeline] = await Promise.all([
        this.getCaseHistory(id),
        this.getInteractionTimeline(id)
      ]);

      const fullCaller = {
        ...caller,
        caseHistory,
        interactionTimeline
      };
      
      // Cache the result
      await redisClient.setEx(
        cacheKeys.caller(id),
        3600,
        JSON.stringify(fullCaller)
      );

      return fullCaller;
    } catch (error) {
      console.error('Error finding caller by ID:', error);
      throw new Error('Failed to find caller');
    }
  }

  static async findByPhone(phone: string): Promise<Caller | null> {
    const normalizedPhone = phone.replace(/\D/g, '');
    const query = 'SELECT * FROM callers WHERE REPLACE(REPLACE(phone, \'-\', \'\'), \' \', \'\') = $1';
    
    try {
      const result = await pool.query(query, [normalizedPhone]);
      if (result.rows.length === 0) {
        return null;
      }

      return this.findById(result.rows[0].id);
    } catch (error) {
      console.error('Error finding caller by phone:', error);
      throw new Error('Failed to find caller by phone');
    }
  }

  static async findByEmail(email: string): Promise<Caller | null> {
    const query = 'SELECT * FROM callers WHERE LOWER(email) = LOWER($1)';
    
    try {
      const result = await pool.query(query, [email]);
      if (result.rows.length === 0) {
        return null;
      }

      return this.findById(result.rows[0].id);
    } catch (error) {
      console.error('Error finding caller by email:', error);
      throw new Error('Failed to find caller by email');
    }
  }

  static async update(id: string, updates: Partial<Caller>): Promise<void> {
    const setClause = [];
    const values = [];
    let paramIndex = 1;

    for (const [key, value] of Object.entries(updates)) {
      if (key === 'id' || key === 'createdAt' || key === 'updatedAt') continue;
      
      if (key === 'preferences' || key === 'flags') {
        setClause.push(`${this.camelToSnake(key)} = $${paramIndex}`);
        values.push(JSON.stringify(value));
      } else if (key === 'preferredAttorneyId') {
        setClause.push('preferred_attorney_id = $' + paramIndex);
        values.push(value || null);
      } else {
        setClause.push(`${this.camelToSnake(key)} = $${paramIndex}`);
        values.push(value);
      }
      paramIndex++;
    }

    if (setClause.length === 0) return;

    setClause.push('updated_at = NOW()');
    values.push(id);

    const query = `UPDATE callers SET ${setClause.join(', ')} WHERE id = $${paramIndex}`;
    
    try {
      await pool.query(query, values);
      
      // Invalidate cache
      await redisClient.del(cacheKeys.caller(id));
      
      // Update VIP status if changed
      if (updates.isVip !== undefined) {
        if (updates.isVip) {
          await redisClient.sAdd(cacheKeys.vipCallers(), id);
        } else {
          await redisClient.sRem(cacheKeys.vipCallers(), id);
        }
      }
    } catch (error) {
      console.error('Error updating caller:', error);
      throw new Error('Failed to update caller');
    }
  }

  static async getCaseHistory(callerId: string): Promise<Case[]> {
    const query = `
      SELECT * FROM cases 
      WHERE caller_id = $1 
      ORDER BY created_at DESC
    `;
    
    try {
      const result = await pool.query(query, [callerId]);
      return result.rows;
    } catch (error) {
      console.error('Error getting case history:', error);
      throw new Error('Failed to get case history');
    }
  }

  static async getInteractionTimeline(callerId: string): Promise<Interaction[]> {
    const query = `
      SELECT * FROM interactions 
      WHERE caller_id = $1 
      ORDER BY created_at DESC
    `;
    
    try {
      const result = await pool.query(query, [callerId]);
      return result.rows;
    } catch (error) {
      console.error('Error getting interaction timeline:', error);
      throw new Error('Failed to get interaction timeline');
    }
  }

  static async detectRepeatCaller(phone: string, email?: string): Promise<Caller | null> {
    if (phone) {
      const caller = await this.findByPhone(phone);
      if (caller) return caller;
    }
    
    if (email) {
      const caller = await this.findByEmail(email);
      if (caller) return caller;
    }
    
    return null;
  }

  static async getVipCallers(): Promise<Caller[]> {
    // Try cache first
    const vipIds = await redisClient.sMembers(cacheKeys.vipCallers());
    
    if (vipIds.length > 0) {
      const callers = await Promise.all(
        vipIds.map(id => this.findById(id))
      );
      return callers.filter(caller => caller !== null) as Caller[];
    }

    const query = 'SELECT * FROM callers WHERE is_vip = true ORDER BY created_at DESC';
    
    try {
      const result = await pool.query(query);
      
      // Cache the VIP IDs
      const ids = result.rows.map(caller => caller.id);
      if (ids.length > 0) {
        await redisClient.sAdd(cacheKeys.vipCallers(), ids);
      }
      
      return result.rows;
    } catch (error) {
      console.error('Error getting VIP callers:', error);
      throw new Error('Failed to get VIP callers');
    }
  }

  static async addInteraction(interaction: Omit<Interaction, 'id' | 'createdAt'>): Promise<Interaction> {
    const query = `
      INSERT INTO interactions (
        caller_id, case_id, attorney_id, type, channel, 
        duration, summary, transcript, metadata
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING *
    `;
    
    const values = [
      interaction.callerId,
      interaction.caseId || null,
      interaction.attorneyId || null,
      interaction.type,
      interaction.channel,
      interaction.duration || null,
      interaction.summary || null,
      interaction.transcript || null,
      JSON.stringify(interaction.metadata)
    ];

    try {
      const result = await pool.query(query, values);
      const newInteraction = result.rows[0];
      
      // Invalidate caller cache
      await redisClient.del(cacheKeys.caller(interaction.callerId));
      
      return newInteraction;
    } catch (error) {
      console.error('Error adding interaction:', error);
      throw new Error('Failed to add interaction');
    }
  }

  private static camelToSnake(str: string): string {
    return str.replace(/[A-Z]/g, letter => `_${letter.toLowerCase()}`);
  }
}
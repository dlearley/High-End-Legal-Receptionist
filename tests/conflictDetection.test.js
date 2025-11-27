const ConflictDetectionService = require('../src/services/conflictDetection');
const { getDatabase } = require('../src/database/init');

describe('ConflictDetectionService', () => {
  let conflictService;
  let db;

  beforeAll(async () => {
    // Initialize test database
    db = getDatabase();
    conflictService = new ConflictDetectionService();
  });

  beforeEach(async () => {
    // Clean up test data
    await new Promise((resolve, reject) => {
      db.run('DELETE FROM adverse_parties', (err) => {
        if (err) reject(err);
        else resolve();
      });
    });
    await new Promise((resolve, reject) => {
      db.run('DELETE FROM client_records', (err) => {
        if (err) reject(err);
        else resolve();
      });
    });
    await new Promise((resolve, reject) => {
      db.run('DELETE FROM conflict_checks', (err) => {
        if (err) reject(err);
        else resolve();
      });
    });
  });

  describe('checkConflict', () => {
    test('should return no conflict for clean caller', async () => {
      const callerInfo = {
        name: 'John Doe',
        phone: '555-123-4567',
        email: 'john@example.com'
      };
      
      const result = await conflictService.checkConflict(callerInfo, 'attorney_001');
      
      expect(result.conflictFound).toBe(false);
      expect(result.severity).toBe('none');
      expect(result.conflictingEntities).toHaveLength(0);
      expect(result.responseTimeMs).toBeLessThan(100);
    });

    test('should detect conflict with adverse party', async () => {
      // Add adverse party
      await conflictService.addAdverseParty({
        entityName: 'John Doe',
        entityType: 'individual',
        opposingCounsel: 'Opposing Counsel',
        caseNumber: 'CASE-001',
        jurisdiction: 'California'
      }, 'admin');

      const callerInfo = {
        name: 'John Doe',
        phone: '555-123-4567'
      };

      const result = await conflictService.checkConflict(callerInfo, 'attorney_001');

      expect(result.conflictFound).toBe(true);
      expect(result.severity).toBe('critical');
      expect(result.conflictingEntities).toHaveLength(1);
      expect(result.conflictingEntities[0].type).toBe('adverse_party');
    });

    test('should detect conflict with existing client', async () => {
      // Add existing client
      await new Promise((resolve, reject) => {
        const sql = `
          INSERT INTO client_records (
            client_name, client_id, contact_info, attorney_assigned
          ) VALUES (?, ?, ?, ?)
        `;
        db.run(sql, ['Jane Smith', 'client_001', '555-987-6543', 'attorney_002'], (err) => {
          if (err) reject(err);
          else resolve();
        });
      });

      const callerInfo = {
        name: 'Jane Smith',
        phone: '555-987-6543'
      };

      const result = await conflictService.checkConflict(callerInfo, 'attorney_001');

      expect(result.conflictFound).toBe(true);
      expect(result.conflictingEntities).toHaveLength(1);
      expect(result.conflictingEntities[0].type).toBe('existing_client');
    });

    test('should complete conflict check within 100ms', async () => {
      const startTime = Date.now();
      
      const callerInfo = {
        name: 'Test User',
        phone: '555-555-5555'
      };

      await conflictService.checkConflict(callerInfo, 'attorney_001');
      
      const endTime = Date.now();
      const duration = endTime - startTime;
      
      expect(duration).toBeLessThan(100);
    });
  });

  describe('addAdverseParty', () => {
    test('should successfully add adverse party', async () => {
      const partyInfo = {
        entityName: 'ABC Corporation',
        entityType: 'corporation',
        opposingCounsel: 'Law Firm XYZ',
        caseNumber: 'CASE-002',
        jurisdiction: 'New York'
      };

      const result = await conflictService.addAdverseParty(partyInfo, 'admin');

      expect(result.success).toBe(true);
      expect(result.id).toBeDefined();
    });
  });

  describe('getConflictStatistics', () => {
    test('should return accurate statistics', async () => {
      // Perform some conflict checks
      await conflictService.checkConflict({ name: 'Test 1' }, 'attorney_001');
      await conflictService.checkConflict({ name: 'Test 2' }, 'attorney_001');

      const stats = await conflictService.getConflictStatistics('7d');

      expect(stats.total_checks).toBe(2);
      expect(stats.avg_response_time).toBeGreaterThan(0);
    });
  });
});
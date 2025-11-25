exports.seed = async function(knex) {
  // Seed practice areas
  await knex('practice_areas').del();
  await knex('practice_areas').insert([
    {
      id: knex.raw('uuid_generate_v4()'),
      name: 'Personal Injury',
      description: 'Motor vehicle accidents, slip and fall, workplace injuries',
      average_case_value: 25000.00,
      typical_duration_days: 180
    },
    {
      id: knex.raw('uuid_generate_v4()'),
      name: 'Family Law',
      description: 'Divorce, custody, adoption, prenuptial agreements',
      average_case_value: 15000.00,
      typical_duration_days: 120
    },
    {
      id: knex.raw('uuid_generate_v4()'),
      name: 'Criminal Defense',
      description: 'DUI, drug offenses, assault, theft',
      average_case_value: 20000.00,
      typical_duration_days: 90
    },
    {
      id: knex.raw('uuid_generate_v4()'),
      name: 'Real Estate',
      description: 'Property transactions, disputes, zoning issues',
      average_case_value: 35000.00,
      typical_duration_days: 60
    },
    {
      id: knex.raw('uuid_generate_v4()'),
      name: 'Business Law',
      description: 'Contracts, incorporation, compliance, litigation',
      average_case_value: 50000.00,
      typical_duration_days: 240
    }
  ]);

  // Seed case types
  const practiceAreas = await knex('practice_areas').select('id', 'name');
  const personalInjuryId = practiceAreas.find(pa => pa.name === 'Personal Injury').id;
  const familyLawId = practiceAreas.find(pa => pa.name === 'Family Law').id;
  const criminalDefenseId = practiceAreas.find(pa => pa.name === 'Criminal Defense').id;
  const realEstateId = practiceAreas.find(pa => pa.name === 'Real Estate').id;
  const businessLawId = practiceAreas.find(pa => pa.name === 'Business Law').id;

  await knex('case_types').del();
  await knex('case_types').insert([
    // Personal Injury cases
    { id: knex.raw('uuid_generate_v4()'), name: 'Car Accident', practice_area_id: personalInjuryId, base_value: 30000.00, expected_duration_days: 150 },
    { id: knex.raw('uuid_generate_v4()'), name: 'Slip and Fall', practice_area_id: personalInjuryId, base_value: 20000.00, expected_duration_days: 180 },
    { id: knex.raw('uuid_generate_v4()'), name: 'Workplace Injury', practice_area_id: personalInjuryId, base_value: 25000.00, expected_duration_days: 210 },
    
    // Family Law cases
    { id: knex.raw('uuid_generate_v4()'), name: 'Divorce', practice_area_id: familyLawId, base_value: 15000.00, expected_duration_days: 120 },
    { id: knex.raw('uuid_generate_v4()'), name: 'Child Custody', practice_area_id: familyLawId, base_value: 10000.00, expected_duration_days: 90 },
    { id: knex.raw('uuid_generate_v4()'), name: 'Prenuptial Agreement', practice_area_id: familyLawId, base_value: 5000.00, expected_duration_days: 30 },
    
    // Criminal Defense cases
    { id: knex.raw('uuid_generate_v4()'), name: 'DUI', practice_area_id: criminalDefenseId, base_value: 15000.00, expected_duration_days: 60 },
    { id: knex.raw('uuid_generate_v4()'), name: 'Drug Offense', practice_area_id: criminalDefenseId, base_value: 25000.00, expected_duration_days: 120 },
    { id: knex.raw('uuid_generate_v4()'), name: 'Assault', practice_area_id: criminalDefenseId, base_value: 20000.00, expected_duration_days: 90 },
    
    // Real Estate cases
    { id: knex.raw('uuid_generate_v4()'), name: 'Property Purchase', practice_area_id: realEstateId, base_value: 3000.00, expected_duration_days: 45 },
    { id: knex.raw('uuid_generate_v4()'), name: 'Property Dispute', practice_area_id: realEstateId, base_value: 25000.00, expected_duration_days: 90 },
    { id: knex.raw('uuid_generate_v4()'), name: 'Zoning Issue', practice_area_id: realEstateId, base_value: 15000.00, expected_duration_days: 75 },
    
    // Business Law cases
    { id: knex.raw('uuid_generate_v4()'), name: 'Contract Review', practice_area_id: businessLawId, base_value: 5000.00, expected_duration_days: 30 },
    { id: knex.raw('uuid_generate_v4()'), name: 'Business Formation', practice_area_id: businessLawId, base_value: 10000.00, expected_duration_days: 60 },
    { id: knex.raw('uuid_generate_v4()'), name: 'Commercial Litigation', practice_area_id: businessLawId, base_value: 75000.00, expected_duration_days: 300 }
  ]);

  // Seed attorneys
  await knex('attorneys').del();
  await knex('attorneys').insert([
    {
      id: knex.raw('uuid_generate_v4()'),
      first_name: 'Sarah',
      last_name: 'Johnson',
      email: 'sarah.johnson@luxelegal.com',
      phone: '555-0101',
      practice_area_id: personalInjuryId,
      hourly_rate: 350.00,
      is_active: true
    },
    {
      id: knex.raw('uuid_generate_v4()'),
      first_name: 'Michael',
      last_name: 'Chen',
      email: 'michael.chen@luxelegal.com',
      phone: '555-0102',
      practice_area_id: familyLawId,
      hourly_rate: 300.00,
      is_active: true
    },
    {
      id: knex.raw('uuid_generate_v4()'),
      first_name: 'Emily',
      last_name: 'Rodriguez',
      email: 'emily.rodriguez@luxelegal.com',
      phone: '555-0103',
      practice_area_id: criminalDefenseId,
      hourly_rate: 400.00,
      is_active: true
    },
    {
      id: knex.raw('uuid_generate_v4()'),
      first_name: 'David',
      last_name: 'Williams',
      email: 'david.williams@luxelegal.com',
      phone: '555-0104',
      practice_area_id: realEstateId,
      hourly_rate: 275.00,
      is_active: true
    },
    {
      id: knex.raw('uuid_generate_v4()'),
      first_name: 'Jennifer',
      last_name: 'Taylor',
      email: 'jennifer.taylor@luxelegal.com',
      phone: '555-0105',
      practice_area_id: businessLawId,
      hourly_rate: 450.00,
      is_active: true
    }
  ]);

  console.log('Database seeded successfully');
};
exports.up = function(knex) {
  return knex.schema
    // Create practice areas dimension table
    .createTable('practice_areas', function(table) {
      table.uuid('id').primary().defaultTo(knex.raw('uuid_generate_v4()'));
      table.string('name').notNullable().unique();
      table.string('description');
      table.decimal('average_case_value', 10, 2);
      table.integer('typical_duration_days');
      table.timestamp('created_at').defaultTo(knex.fn.now());
      table.timestamp('updated_at').defaultTo(knex.fn.now());
    })
    
    // Create attorneys dimension table
    .createTable('attorneys', function(table) {
      table.uuid('id').primary().defaultTo(knex.raw('uuid_generate_v4()'));
      table.string('first_name').notNullable();
      table.string('last_name').notNullable();
      table.string('email').notNullable().unique();
      table.string('phone');
      table.uuid('practice_area_id').references('id').inTable('practice_areas');
      table.decimal('hourly_rate', 10, 2);
      table.boolean('is_active').defaultTo(true);
      table.timestamp('created_at').defaultTo(knex.fn.now());
      table.timestamp('updated_at').defaultTo(knex.fn.now());
    })
    
    // Create clients dimension table
    .createTable('clients', function(table) {
      table.uuid('id').primary().defaultTo(knex.raw('uuid_generate_v4()'));
      table.string('first_name').notNullable();
      table.string('last_name').notNullable();
      table.string('phone').notNullable();
      table.string('email');
      table.string('company');
      table.timestamp('created_at').defaultTo(knex.fn.now());
      table.timestamp('updated_at').defaultTo(knex.fn.now());
    })
    
    // Create case types dimension table
    .createTable('case_types', function(table) {
      table.uuid('id').primary().defaultTo(knex.raw('uuid_generate_v4()'));
      table.string('name').notNullable();
      table.uuid('practice_area_id').references('id').inTable('practice_areas');
      table.decimal('base_value', 10, 2);
      table.integer('expected_duration_days');
      table.timestamp('created_at').defaultTo(knex.fn.now());
    })
    
    // Create call events table (time-series)
    .createTable('call_events', function(table) {
      table.uuid('id').primary().defaultTo(knex.raw('uuid_generate_v4()'));
      table.timestamp('event_time').notNullable();
      table.string('event_type').notNullable(); // 'incoming', 'answered', 'transferred', 'ended'
      table.uuid('call_id').notNullable();
      table.uuid('client_id').references('id').inTable('clients');
      table.string('phone_number').notNullable();
      table.integer('duration_seconds');
      table.string('status'); // 'active', 'completed', 'abandoned'
      table.string('disposition');
      table.jsonb('metadata');
      table.index(['event_time'], 'call_events_time_idx');
      table.index(['call_id'], 'call_events_call_id_idx');
    })
    
    // Create intake events table
    .createTable('intake_events', function(table) {
      table.uuid('id').primary().defaultTo(knex.raw('uuid_generate_v4()'));
      table.timestamp('event_time').notNullable();
      table.string('event_type').notNullable(); // 'started', 'qualified', 'disqualified', 'completed'
      table.uuid('call_id').references('call_id').inTable('call_events');
      table.uuid('client_id').references('id').inTable('clients');
      table.uuid('practice_area_id').references('id').inTable('practice_areas');
      table.uuid('case_type_id').references('id').inTable('case_types');
      table.decimal('estimated_value', 10, 2);
      text('notes');
      table.jsonb('metadata');
      table.index(['event_time'], 'intake_events_time_idx');
    })
    
    // Create routing events table
    .createTable('routing_events', function(table) {
      table.uuid('id').primary().defaultTo(knex.raw('uuid_generate_v4()'));
      table.timestamp('event_time').notNullable();
      table.string('event_type').notNullable(); // 'assigned', 'transferred', 'escalated'
      table.uuid('call_id').references('call_id').inTable('call_events');
      table.uuid('attorney_id').references('id').inTable('attorneys');
      table.string('from_queue');
      table.string('to_queue');
      table.integer('wait_time_seconds');
      table.jsonb('metadata');
      table.index(['event_time'], 'routing_events_time_idx');
    })
    
    // Create cases table
    .createTable('cases', function(table) {
      table.uuid('id').primary().defaultTo(knex.raw('uuid_generate_v4()'));
      table.string('case_number').notNullable().unique();
      table.uuid('client_id').references('id').inTable('clients');
      table.uuid('attorney_id').references('id').inTable('attorneys');
      table.uuid('practice_area_id').references('id').inTable('practice_areas');
      table.uuid('case_type_id').references('id').inTable('case_types');
      table.uuid('originating_call_id').references('call_id').inTable('call_events');
      table.decimal('estimated_value', 10, 2);
      table.decimal('actual_value', 10, 2);
      table.string('status'); // 'intake', 'active', 'settled', 'closed', 'lost'
      table.timestamp('intake_date').notNullable();
      table.timestamp('assignment_date');
      table.timestamp('closed_date');
      text('description');
      table.jsonb('metadata');
      table.timestamp('created_at').defaultTo(knex.fn.now());
      table.timestamp('updated_at').defaultTo(knex.fn.now());
      table.index(['status'], 'cases_status_idx');
      table.index(['intake_date'], 'cases_intake_date_idx');
    })
    
    // Create sentiment analysis table
    .createTable('sentiment_analysis', function(table) {
      table.uuid('id').primary().defaultTo(knex.raw('uuid_generate_v4()'));
      table.uuid('call_id').references('call_id').inTable('call_events');
      table.timestamp('analysis_time').notNullable();
      table.decimal('sentiment_score', 3, 2); // -1.0 to 1.0
      table.string('sentiment_label'); // 'positive', 'neutral', 'negative'
      table.decimal('stress_level', 3, 2); // 0.0 to 1.0
      table.decimal('urgency_level', 3, 2); // 0.0 to 1.0
      table.decimal('churn_risk', 3, 2); // 0.0 to 1.0
      table.jsonb('emotional_indicators');
      table.jsonb('keywords');
      table.index(['call_id'], 'sentiment_call_id_idx');
      table.index(['churn_risk'], 'sentiment_churn_risk_idx');
    })
    
    // Create performance metrics table
    .createTable('performance_metrics', function(table) {
      table.uuid('id').primary().defaultTo(knex.raw('uuid_generate_v4()'));
      table.timestamp('metric_time').notNullable();
      table.string('metric_type').notNullable(); // 'conversion_rate', 'utilization', 'revenue', etc.
      table.string('dimension_type'); // 'practice_area', 'attorney', 'time_period'
      table.uuid('dimension_id');
      table.decimal('metric_value', 15, 4);
      table.jsonb('metadata');
      table.index(['metric_time', 'metric_type'], 'performance_metrics_idx');
    });
};

exports.down = function(knex) {
  return knex.schema
    .dropTableIfExists('performance_metrics')
    .dropTableIfExists('sentiment_analysis')
    .dropTableIfExists('cases')
    .dropTableIfExists('routing_events')
    .dropTableIfExists('intake_events')
    .dropTableIfExists('call_events')
    .dropTableIfExists('case_types')
    .dropTableIfExists('clients')
    .dropTableIfExists('attorneys')
    .dropTableIfExists('practice_areas');
};
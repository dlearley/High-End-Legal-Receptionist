-- Create attorneys table
CREATE TABLE IF NOT EXISTS attorneys (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    phone VARCHAR(20) NOT NULL,
    practice_areas JSONB NOT NULL,
    seniority_level VARCHAR(50) NOT NULL CHECK (seniority_level IN ('junior', 'associate', 'senior_associate', 'partner', 'senior_partner')),
    current_availability VARCHAR(50) NOT NULL DEFAULT 'available' CHECK (current_availability IN ('available', 'busy', 'unavailable', 'on_vacation', 'in_court')),
    is_on_call BOOLEAN DEFAULT false,
    vip_client_relationships JSONB DEFAULT '[]',
    billable_rate DECIMAL(10,2) NOT NULL,
    max_concurrent_cases INTEGER NOT NULL DEFAULT 10,
    current_case_load INTEGER NOT NULL DEFAULT 0,
    specialization_score JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create callers table
CREATE TABLE IF NOT EXISTS callers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    email VARCHAR(255) UNIQUE,
    phone VARCHAR(20) NOT NULL,
    is_vip BOOLEAN DEFAULT false,
    preferred_attorney_id UUID REFERENCES attorneys(id),
    preferences JSONB DEFAULT '{}',
    flags JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create cases table
CREATE TABLE IF NOT EXISTS cases (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    caller_id UUID NOT NULL REFERENCES callers(id) ON DELETE CASCADE,
    attorney_id UUID REFERENCES attorneys(id) ON DELETE SET NULL,
    practice_area VARCHAR(50) NOT NULL CHECK (practice_area IN ('corporate', 'litigation', 'real_estate', 'family_law', 'criminal', 'immigration', 'intellectual_property', 'tax', 'employment', 'bankruptcy')),
    case_type VARCHAR(255) NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'pending', 'closed', 'archived')),
    urgency VARCHAR(50) NOT NULL CHECK (urgency IN ('low', 'medium', 'high', 'emergency')),
    description TEXT NOT NULL,
    conflict_flags JSONB DEFAULT '[]',
    outcome VARCHAR(50),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    closed_at TIMESTAMP WITH TIME ZONE
);

-- Create interactions table
CREATE TABLE IF NOT EXISTS interactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    caller_id UUID NOT NULL REFERENCES callers(id) ON DELETE CASCADE,
    case_id UUID REFERENCES cases(id) ON DELETE SET NULL,
    attorney_id UUID REFERENCES attorneys(id) ON DELETE SET NULL,
    type VARCHAR(50) NOT NULL CHECK (type IN ('initial_consultation', 'follow_up', 'case_update', 'document_review', 'court_appearance', 'general_inquiry')),
    channel VARCHAR(50) NOT NULL CHECK (channel IN ('phone', 'sms', 'email', 'chat', 'video', 'in_person')),
    duration INTEGER, -- Duration in seconds
    summary TEXT,
    transcript TEXT,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create transfer_events table for logging call transfers
CREATE TABLE IF NOT EXISTS transfer_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    caller_id UUID NOT NULL REFERENCES callers(id) ON DELETE CASCADE,
    from_attorney_id UUID REFERENCES attorneys(id) ON DELETE SET NULL,
    to_attorney_id UUID NOT NULL REFERENCES attorneys(id) ON DELETE CASCADE,
    case_id UUID REFERENCES cases(id) ON DELETE SET NULL,
    briefing JSONB NOT NULL,
    routing_decision JSONB NOT NULL,
    success BOOLEAN NOT NULL,
    transfer_time INTEGER NOT NULL, -- Time in milliseconds
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create queue_items table for call queuing
CREATE TABLE IF NOT EXISTS queue_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    caller_id UUID NOT NULL REFERENCES callers(id) ON DELETE CASCADE,
    case_id UUID REFERENCES cases(id) ON DELETE SET NULL,
    priority INTEGER NOT NULL DEFAULT 50,
    routing_request JSONB NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    estimated_wait_time INTEGER NOT NULL, -- Time in minutes
    callback_scheduled TIMESTAMP WITH TIME ZONE,
    processed_at TIMESTAMP WITH TIME ZONE,
    processed BOOLEAN DEFAULT false
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_attorneys_practice_areas ON attorneys USING GIN(practice_areas);
CREATE INDEX IF NOT EXISTS idx_attorneys_availability ON attorneys(current_availability, is_on_call);
CREATE INDEX IF NOT EXISTS idx_attorneys_seniority ON attorneys(seniority_level);
CREATE INDEX IF NOT EXISTS idx_callers_phone ON callers(phone);
CREATE INDEX IF NOT EXISTS idx_callers_email ON callers(email);
CREATE INDEX IF NOT EXISTS idx_callers_vip ON callers(is_vip);
CREATE INDEX IF NOT EXISTS idx_cases_caller_id ON cases(caller_id);
CREATE INDEX IF NOT EXISTS idx_cases_attorney_id ON cases(attorney_id);
CREATE INDEX IF NOT EXISTS idx_cases_practice_area ON cases(practice_area);
CREATE INDEX IF NOT EXISTS idx_cases_status ON cases(status);
CREATE INDEX IF NOT EXISTS idx_cases_urgency ON cases(urgency);
CREATE INDEX IF NOT EXISTS idx_interactions_caller_id ON interactions(caller_id);
CREATE INDEX IF NOT EXISTS idx_interactions_case_id ON interactions(case_id);
CREATE INDEX IF NOT EXISTS idx_interactions_created_at ON interactions(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_transfer_events_caller_id ON transfer_events(caller_id);
CREATE INDEX IF NOT EXISTS idx_transfer_events_created_at ON transfer_events(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_queue_items_priority ON queue_items(priority DESC, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_queue_items_processed ON queue_items(processed, processed_at);

-- Create trigger for updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_attorneys_updated_at BEFORE UPDATE ON attorneys
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_callers_updated_at BEFORE UPDATE ON callers
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_cases_updated_at BEFORE UPDATE ON cases
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Create view for attorney availability
CREATE OR REPLACE VIEW attorney_availability AS
SELECT 
    id,
    name,
    email,
    phone,
    practice_areas,
    seniority_level,
    current_availability,
    is_on_call,
    current_case_load,
    max_concurrent_cases,
    CASE 
        WHEN current_case_load >= max_concurrent_cases THEN 'full'
        WHEN current_case_load >= max_concurrent_cases * 0.8 THEN 'high_load'
        WHEN current_case_load >= max_concurrent_cases * 0.5 THEN 'medium_load'
        ELSE 'low_load'
    END as load_status,
    available_capacity = max_concurrent_cases - current_case_load
FROM attorneys
WHERE current_availability != 'unavailable';

-- Create view for caller statistics
CREATE OR REPLACE VIEW caller_statistics AS
SELECT 
    c.id,
    c.first_name,
    c.last_name,
    c.is_vip,
    COUNT(DISTINCT ca.id) as total_cases,
    COUNT(DISTINCT CASE WHEN ca.status IN ('open', 'in_progress', 'pending') THEN ca.id END) as open_cases,
    COUNT(DISTINCT i.id) as total_interactions,
    MAX(i.created_at) as last_interaction,
    CASE 
        WHEN COUNT(DISTINCT ca.id) >= 10 THEN 'high_volume'
        WHEN COUNT(DISTINCT ca.id) >= 5 THEN 'medium_volume'
        ELSE 'low_volume'
    END as case_volume_level
FROM callers c
LEFT JOIN cases ca ON c.id = ca.caller_id
LEFT JOIN interactions i ON c.id = i.caller_id
GROUP BY c.id, c.first_name, c.last_name, c.is_vip;

-- Insert sample data for testing
INSERT INTO attorneys (name, email, phone, practice_areas, seniority_level, billable_rate, max_concurrent_cases, specialization_score) VALUES
('John Smith', 'john.smith@luxefront.com', '+1-555-0101', '["litigation", "corporate"]', 'senior_partner', 750.00, 15, '{"litigation": 0.95, "corporate": 0.85}'),
('Sarah Johnson', 'sarah.johnson@luxefront.com', '+1-555-0102', '["family_law", "real_estate"]', 'partner', 650.00, 12, '{"family_law": 0.90, "real_estate": 0.80}'),
('Michael Chen', 'michael.chen@luxefront.com', '+1-555-0103', '["intellectual_property", "corporate"]', 'senior_associate', 450.00, 10, '{"intellectual_property": 0.88, "corporate": 0.75}'),
('Emily Davis', 'emily.davis@luxefront.com', '+1-555-0104', '["criminal", "immigration"]', 'associate', 350.00, 8, '{"criminal": 0.82, "immigration": 0.78}'),
('Robert Wilson', 'robert.wilson@luxefront.com', '+1-555-0105', '["tax", "bankruptcy"]', 'associate', 325.00, 8, '{"tax": 0.85, "bankruptcy": 0.80}');

-- Set some attorneys as on-call
UPDATE attorneys SET is_on_call = true WHERE name IN ('John Smith', 'Sarah Johnson');

-- Insert sample callers
INSERT INTO callers (first_name, last_name, email, phone, is_vip, preferences, flags) VALUES
('James', 'Wilson', 'james.wilson@email.com', '+1-555-1001', true, '{"preferredChannel": "phone", "preferredContactTime": "09:00-17:00", "language": "en", "timezone": "America/New_York"}', '{"isChronicLitigant": false, "potentialFraud": false, "highMaintenance": false, "paymentIssues": false, "conflicts": []}'),
('Maria', 'Garcia', 'maria.garcia@email.com', '+1-555-1002', false, '{"preferredChannel": "email", "preferredContactTime": "10:00-16:00", "language": "en", "timezone": "America/Los_Angeles"}', '{"isChronicLitigant": false, "potentialFraud": false, "highMaintenance": false, "paymentIssues": false, "conflicts": []}'),
('David', 'Brown', 'david.brown@email.com', '+1-555-1003', true, '{"preferredChannel": "phone", "preferredContactTime": "08:00-18:00", "language": "en", "timezone": "America/Chicago"}', '{"isChronicLitigant": false, "potentialFraud": false, "highMaintenance": true, "paymentIssues": false, "conflicts": []}');

-- Insert sample cases
INSERT INTO cases (caller_id, attorney_id, practice_area, case_type, status, urgency, description, conflict_flags) VALUES
((SELECT id FROM callers WHERE email = 'james.wilson@email.com'), (SELECT id FROM attorneys WHERE email = 'john.smith@luxefront.com'), 'litigation', 'Breach of Contract', 'in_progress', 'high', 'Commercial dispute regarding breach of service agreement', '[]'),
((SELECT id FROM callers WHERE email = 'maria.garcia@email.com'), (SELECT id FROM attorneys WHERE email = 'sarah.johnson@luxefront.com'), 'real_estate', 'Property Purchase', 'open', 'medium', 'Residential property purchase agreement review', '[]'),
((SELECT id FROM callers WHERE email = 'david.brown@email.com'), (SELECT id FROM attorneys WHERE email = 'michael.chen@luxefront.com'), 'intellectual_property', 'Trademark Application', 'open', 'low', 'Federal trademark registration for business name', '[]');

-- Insert sample interactions
INSERT INTO interactions (caller_id, case_id, attorney_id, type, channel, duration, summary, metadata) VALUES
((SELECT id FROM callers WHERE email = 'james.wilson@email.com'), (SELECT id FROM cases WHERE practice_area = 'litigation'), (SELECT id FROM attorneys WHERE email = 'john.smith@luxefront.com'), 'initial_consultation', 'phone', 1800, 'Initial consultation regarding breach of contract dispute. Client provided documentation and timeline.', '{"call_quality": "good", "client_satisfaction": 4}'),
((SELECT id FROM callers WHERE email = 'maria.garcia@email.com'), (SELECT id FROM cases WHERE practice_area = 'real_estate'), (SELECT id FROM attorneys WHERE email = 'sarah.johnson@luxefront.com'), 'follow_up', 'email', 0, 'Follow-up email with requested property documents and inspection reports', '{"response_time": "2_hours", "attachments": 3}'),
((SELECT id FROM callers WHERE email = 'david.brown@email.com'), (SELECT id FROM cases WHERE practice_area = 'intellectual_property'), (SELECT id FROM attorneys WHERE email = 'michael.chen@luxefront.com'), 'document_review', 'chat', 900, 'Review of trademark application forms and business name availability', '{"documents_reviewed": 5, "issues_found": 1}');
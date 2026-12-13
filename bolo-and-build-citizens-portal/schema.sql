-- NagarPulse Voice — SQLite Database Schema
CREATE TABLE IF NOT EXISTS grievances (
    id TEXT PRIMARY KEY,
    reporter_name TEXT NOT NULL,
    location TEXT NOT NULL,
    description TEXT NOT NULL,
    category TEXT NOT NULL,
    urgency TEXT NOT NULL,
    department TEXT NOT NULL,
    sla TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Draft Ready',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS datasets_catalog (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    records_info TEXT NOT NULL,
    url TEXT NOT NULL,
    notes TEXT NOT NULL
);

INSERT OR IGNORE INTO grievances (id, reporter_name, location, description, category, urgency, department, sla, status, created_at) VALUES
('PULSE-2026-01', 'Ward Resident', 'Ward 14, Nehru Nagar Main Junction, Kurnool', 'Two streetlights near Ward 14 main junction have been flickering and completely dark for three nights, creating an urgent safety hazard for commuters and students at night.', 'Streetlights & Power', 'High', 'Municipal Electrical & Streetlight Wing', 'Target SLA: Within 24-48 hours', 'Routed', '2026-12-13 10:30'),
('PULSE-2026-02', 'Street Citizen', 'Ward 7, Gandhi Bazaar Cross Street, Kurnool', 'There is an urgent water supply pipeline leak on Gandhi Bazaar Cross Street wasting clean drinking water and causing low water pressure in nearby homes since morning.', 'Water Supply', 'High', 'Municipal Water Works & Supply Wing', 'Target SLA: Within 12-24 hours', 'Routed', '2026-12-13 11:05'),
('PULSE-2026-03', 'Daily Commuter', 'Ward 22, Station Approach Road, Kurnool', 'Deep road potholes and rainwater waterlogging on Station Approach Road are slowing traffic and causing two-wheeler skids near the bus stop.', 'Roads & Drainage', 'Medium', 'Municipal Engineering & Roads Wing', 'Target SLA: Within 48-72 hours', 'Draft Ready', '2026-12-13 11:40');

INSERT OR IGNORE INTO datasets_catalog (id, name, records_info, url, notes) VALUES
(1, 'CFPB Consumer Complaints 2024', '500 rows in cfpb_dataset.json', 'https://www.consumerfinance.gov/data-research/consumer-complaints/', 'Integrated complaint dataset.'),
(2, 'OpenStreetMap Nominatim API', 'Free Live Geocoding (No Key)', 'https://nominatim.openstreetmap.org/', 'Location verification endpoint.'),
(3, 'Open-Meteo Weather API', 'Free Live Weather (No Key)', 'https://open-meteo.com/', 'Live weather context endpoint.'),
(4, 'Data.gov.in Open Government Data', 'Public Civic Datasets', 'https://data.gov.in/', 'Open civic datasets portal.'),
(5, 'NYC 311 Service Requests Open Data', 'Public 311 Benchmark', 'https://data.cityofnewyork.us/Social-Services/311-Service-Requests-from-2010-to-Present/erm2-nwe9', 'Municipal service request dataset.');

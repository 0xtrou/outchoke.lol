select 'projects' k, count(*) v from projects union all select 'receipts', count(*) from receipts union all select 'events', count(*) from events union all select 'donors', count(*) from donors;

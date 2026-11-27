-- Sprint 2B enum additions. Kept in their own migration: a new enum value
-- cannot be used in the same transaction that adds it.
alter type verification_status add value if not exists 'retailer_listed';
alter type component_category  add value if not exists 'distribution';

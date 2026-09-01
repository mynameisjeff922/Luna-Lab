alter table tasks add column if not exists due_date date;
create index if not exists tasks_due_date_idx on tasks (due_date);
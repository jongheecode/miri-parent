-- 백화점 옷과 옷장 (PRD-v2 8-1 2단계). 옷은 외형만 바꾼다
create table inventory (
    child_id   bigint not null references child (id) on delete cascade,
    item_id    text not null,
    bought_at  timestamptz not null default now(),
    primary key (child_id, item_id)
);
alter table child add column outfit text;

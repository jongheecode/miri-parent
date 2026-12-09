-- 같이 장 보기를 서점·장난감 가게로 넓힌다 (PRD-v2 8-1). 지금까지의 기록은 편의점
alter table purchase add column shop text not null default 'STORE';
create index purchase_child_shop_day on purchase (child_id, shop, day);

-- 일과표 블록을 지워도 기록은 남긴다: 주마다 자유 시간이 얼마나 달라졌는지 결산에 쓴다 (PRD-v2 4-1)
alter table schedule_block add column deleted_at timestamptz;

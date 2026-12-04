-- 아이 하나에 엔딩은 한 장 (두 사람이 동시에 열어도 중복 저장되지 않게)
create unique index report_ending on report (period) where kind = 'ending';

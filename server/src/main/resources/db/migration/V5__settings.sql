-- 설정 (기획서 화면 10): 알림 시간, 휴가 모드, 커플 해제, 계정 삭제
alter table users add column push_hour int not null default 8 check (push_hour between 6 and 22);

-- 휴가 모드: 이 날짜까지 성장이 멈춘다 (나이·지표 그대로, 이벤트 없음)
alter table child add column paused_until date;
-- 커플 해제 등으로 성장이 멈춘 날. 30일 뒤 삭제한다
alter table child add column stopped_on date;

-- 계정을 지워도 함께 키운 기록(상대의 리포트)은 남도록, 응답 기록의 사용자만 비운다
alter table interaction alter column user_id drop not null;
alter table interaction drop constraint interaction_user_id_fkey;
alter table interaction add constraint interaction_user_id_fkey foreign key (user_id) references users (id) on delete set null;

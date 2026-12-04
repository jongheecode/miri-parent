-- 커플 모드: 아이가 부르는 이름(엄마·아빠), 한 명만 답한 상태(partial), 의견이 갈렸을 때 아이 반응
alter table child_event drop constraint child_event_status_check;
alter table child_event add constraint child_event_status_check check (status in ('sent', 'partial', 'answered'));
alter table child_event add column reaction text;
update family_member set role = 'mom' where role = 'parent';
alter table family_member add constraint family_member_role_check check (role in ('mom', 'dad'));

-- 실제 동네 (PRD-v2 4-5, 위치 없이 시작하는 방식): 동 이름과 장소의 실제 이름을 부모가 직접 적는다.
-- 좌표는 받지 않는다. 내 화면에서만 쓰고 친구·커뮤니티에는 보이지 않으며, 사건 문구에는 넣지 않는다
alter table family add column dong text;
create table family_place (
    family_id bigint not null references family (id) on delete cascade,
    place_id  text not null,
    name      text not null,
    primary key (family_id, place_id)
);

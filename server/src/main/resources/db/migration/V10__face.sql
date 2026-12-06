-- 얼굴 사진을 올리고 동의한 때 (기획서 '실사 얼굴'). 원본 사진은 저장하지 않는다. 지우면 null
alter table users add column face_at timestamptz;

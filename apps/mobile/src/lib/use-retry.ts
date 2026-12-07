import { useState } from 'react';

/** '다시 불러오기': 오류를 지우고 숫자를 올려 불러오는 effect를 다시 돌린다. [attempt, retry] */
export function useRetry(clear: () => void): [number, () => void] {
  const [attempt, setAttempt] = useState(0);
  return [
    attempt,
    () => {
      clear();
      setAttempt((a) => a + 1);
    },
  ];
}

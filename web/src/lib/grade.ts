/** 초등학교·특수학교는 6학년까지, 중·고등학교는 3학년까지. */
export const gradesFor = (kind: string): number[] =>
  kind === "초등학교" || kind === "특수학교" ? [1, 2, 3, 4, 5, 6] : [1, 2, 3];

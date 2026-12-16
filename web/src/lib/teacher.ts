/** 선생님 이름을 저장·조회하는 과목 키. 나이스가 붙이는 "[보강]", "기말고사[보강]", "* " 표시는 뗀다. */
export function teacherKey(subject: string): string {
  return subject.replace(/^.*\]/, "").replace(/^[*\s]+/, "").trim() || subject.trim();
}

export const notes = [
  { id: "A", sharp: "A", flat: "A" },
  { id: "A#", sharp: "A\u266f", flat: "B\u266d" },
  { id: "B", sharp: "B", flat: "B" },
  { id: "C", sharp: "C", flat: "C" },
  { id: "C#", sharp: "C\u266f", flat: "D\u266d" },
  { id: "D", sharp: "D", flat: "D" },
  { id: "D#", sharp: "D\u266f", flat: "E\u266d" },
  { id: "E", sharp: "E", flat: "E" },
  { id: "F", sharp: "F", flat: "F" },
  { id: "F#", sharp: "F\u266f", flat: "G\u266d" },
  { id: "G", sharp: "G", flat: "G" },
  { id: "G#", sharp: "G\u266f", flat: "A\u266d" }
];

export const NOTE_ALIASES = new Map([
  ["a", "A"], ["la", "A"], ["l\u00e1", "A"],
  ["a#", "A#"], ["a\u266f", "A#"], ["la#", "A#"], ["l\u00e1#", "A#"], ["la\u266f", "A#"], ["l\u00e1\u266f", "A#"], ["bb", "A#"], ["b\u266d", "A#"], ["sib", "A#"], ["si\u266d", "A#"],
  ["b", "B"], ["si", "B"],
  ["c", "C"], ["do", "C"], ["d\u00f3", "C"],
  ["c#", "C#"], ["c\u266f", "C#"], ["do#", "C#"], ["d\u00f3#", "C#"], ["do\u266f", "C#"], ["d\u00f3\u266f", "C#"], ["db", "C#"], ["d\u266d", "C#"], ["reb", "C#"], ["r\u00e9b", "C#"], ["re\u266d", "C#"], ["r\u00e9\u266d", "C#"],
  ["d", "D"], ["re", "D"], ["r\u00e9", "D"],
  ["d#", "D#"], ["d\u266f", "D#"], ["re#", "D#"], ["r\u00e9#", "D#"], ["re\u266f", "D#"], ["r\u00e9\u266f", "D#"], ["eb", "D#"], ["e\u266d", "D#"], ["mib", "D#"], ["mi\u266d", "D#"],
  ["e", "E"], ["mi", "E"],
  ["f", "F"], ["fa", "F"], ["f\u00e1", "F"],
  ["f#", "F#"], ["f\u266f", "F#"], ["fa#", "F#"], ["f\u00e1#", "F#"], ["fa\u266f", "F#"], ["f\u00e1\u266f", "F#"], ["gb", "F#"], ["g\u266d", "F#"], ["solb", "F#"], ["sol\u266d", "F#"],
  ["g", "G"], ["sol", "G"],
  ["g#", "G#"], ["g\u266f", "G#"], ["sol#", "G#"], ["sol\u266f", "G#"], ["ab", "G#"], ["a\u266d", "G#"], ["lab", "G#"], ["l\u00e1\u266d", "G#"], ["la\u266d", "G#"]
]);

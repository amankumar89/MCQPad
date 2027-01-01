export const CREATE_NEW_SUBJECT = "__create_new__";

export function applyUploadChoice(uploads, field, value, customSubject = "") {
  switch (field) {
    case "examChoice":
      return uploads.map((upload) => ({
        ...upload,
        examChoice: value,
        stageChoice: "",
        subjectChoice: "",
        customSubject: "",
      }));
    case "stageChoice":
      return uploads.map((upload) => ({
        ...upload,
        stageChoice: value,
        subjectChoice: "",
        customSubject: "",
      }));
    case "subjectChoice":
      return uploads.map((upload) =>
        upload.layout === "subjects"
          ? upload
          : {
            ...upload,
            subjectChoice: value,
            customSubject: value === CREATE_NEW_SUBJECT ? customSubject : "",
          },
      );
    case "yearChoice":
      return uploads.map((upload) => ({ ...upload, yearChoice: value }));
    default:
      throw new Error(`Unsupported upload choice: ${field}`);
  }
}

export function isUploadSubjectSelected(upload, subjectId) {
  return upload.selectedSubjectIds == null ||
    upload.selectedSubjectIds.includes(subjectId);
}

export function isUploadTopicSelected(upload, subjectId, topicId) {
  const selected = upload.selectedTopicIds?.[subjectId];
  return selected == null || selected.includes(topicId);
}

export function toggleUploadSubject(upload, subjectId, subjects) {
  const selected = upload.selectedSubjectIds == null
    ? subjects.map((subject) => subject.id)
    : upload.selectedSubjectIds;
  return {
    ...upload,
    selectedSubjectIds: selected.includes(subjectId)
      ? selected.filter((id) => id !== subjectId)
      : [...selected, subjectId],
  };
}

export function toggleUploadTopic(upload, subjectId, topicId, subjects) {
  const subject = subjects.find((item) => item.id === subjectId);
  if (!subject) throw new Error(`Unknown upload subject: ${subjectId}`);
  const selected = upload.selectedTopicIds?.[subjectId] ??
    subject.topics.map((topic) => topic.id);
  const next = selected.includes(topicId)
    ? selected.filter((id) => id !== topicId)
    : [...selected, topicId];
  return {
    ...upload,
    selectedTopicIds: {
      ...upload.selectedTopicIds,
      [subjectId]: next,
    },
  };
}

export function selectAllUploadSections(upload, selected, subjects = []) {
  return {
    ...upload,
    selectedSubjectIds: selected ? null : [],
    selectedTopicIds: selected
      ? {}
      : Object.fromEntries(subjects.map((subject) => [
        subject.id,
        [],
      ])),
  };
}

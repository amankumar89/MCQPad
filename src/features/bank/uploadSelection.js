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

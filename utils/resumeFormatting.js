const textField = (key, label, value, fontSize = 11, color = "#141821") => (
  value === null || value === undefined || String(value).trim() === ""
    ? null
    : { key, label, value: String(value), fontSize, color }
);

export const getResumeItemKey = (item, section) => {
  if (item?.id) return String(item.id);
  const serialized = typeof item === "string" ? item : JSON.stringify(item ?? "");
  let hash = 2166136261;
  for (let index = 0; index < serialized.length; index += 1) {
    hash ^= serialized.charCodeAt(index);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return `${section}-${hash.toString(36)}`;
};

export const getResumeEntryGroups = (resume) => ({
  education: (resume?.education || []).map((item, index) => ({
    key: getResumeItemKey(item, "education"),
    label: item.school || `Education ${index + 1}`,
  })),
  experience: (resume?.experience || []).map((item, index) => ({
    key: getResumeItemKey(item, "experience"),
    label: item.jobTitle || item.company || `Experience ${index + 1}`,
  })),
  projects: (resume?.projects || []).map((item, index) => ({
    key: getResumeItemKey(item, "projects"),
    label: item.projectName || `Project ${index + 1}`,
  })),
  skills: (resume?.skills || []).map((item, index) => ({
    key: getResumeItemKey(item, "skill"),
    label: item?.name || item?.skillName || item || `Skill ${index + 1}`,
  })),
});

export const DEFAULT_RESUME_SECTION_ORDER = [
  "header",
  "summary",
  "education",
  "experience",
  "projects",
  "skills",
];

export const RESUME_FORMAT_COLORS = [
  "#141821",
  "#475569",
  "#2563EB",
  "#0F766E",
  "#7C3AED",
  "#BE123C",
  "#B45309",
  "#15803D",
];

export const getResumeTextFields = (resume) => {
  const personal = resume?.personal || {};
  const fields = [];

  fields.push(textField("personal.firstName", "First name", personal.firstName, 25));
  fields.push(textField("personal.lastName", "Last name", personal.lastName, 25));
  fields.push(textField("personal.email", "Email", personal.email, 9, "#475569"));
  fields.push(textField("personal.phone", "Phone", personal.phone, 9, "#475569"));
  fields.push(textField("personal.location", "Location", personal.location, 9, "#475569"));
  fields.push(textField("personal.linkedinUrl", "LinkedIn", personal.linkedinUrl, 9, "#475569"));
  fields.push(textField("personal.websiteUrl", "Website", personal.websiteUrl, 9, "#475569"));
  fields.push(textField("personal.professionalSummary", "Professional summary", personal.professionalSummary));
  fields.push(textField("section.education", "Education heading", "Education", 12));

  (resume?.education || []).forEach((item, index) => {
    const key = getResumeItemKey(item, "education");
    fields.push(textField(`education.${key}.school`, `Education ${index + 1}: school`, item.school));
    fields.push(textField(`education.${key}.degree`, `Education ${index + 1}: degree`, item.degree, 9, "#475569"));
    fields.push(textField(`education.${key}.field`, `Education ${index + 1}: field`, item.field, 9, "#475569"));
    fields.push(textField(`education.${key}.startDate`, `Education ${index + 1}: start date`, item.startDate, 9, "#475569"));
    fields.push(textField(`education.${key}.endDate`, `Education ${index + 1}: end date`, item.isCurrent ? "Present" : item.endDate, 9, "#475569"));
    fields.push(textField(`education.${key}.achievements`, `Education ${index + 1}: achievements`, item.achievements));
    fields.push(textField(`education.${key}.gpa`, `Education ${index + 1}: GPA`, item.gpa));
  });

  fields.push(textField("section.experience", "Experience heading", "Experience", 12));
  (resume?.experience || []).forEach((item, index) => {
    const key = getResumeItemKey(item, "experience");
    fields.push(textField(`experience.${key}.jobTitle`, `Experience ${index + 1}: job title`, item.jobTitle || item.company));
    fields.push(textField(`experience.${key}.company`, `Experience ${index + 1}: company`, item.company, 9, "#475569"));
    fields.push(textField(`experience.${key}.location`, `Experience ${index + 1}: location`, item.location, 9, "#475569"));
    fields.push(textField(`experience.${key}.startDate`, `Experience ${index + 1}: start date`, item.startDate, 9, "#475569"));
    fields.push(textField(`experience.${key}.endDate`, `Experience ${index + 1}: end date`, item.isCurrent ? "Present" : item.endDate, 9, "#475569"));
    fields.push(textField(`experience.${key}.description`, `Experience ${index + 1}: description`, item.description));
  });

  fields.push(textField("section.projects", "Projects heading", "Projects", 12));
  (resume?.projects || []).forEach((item, index) => {
    const key = getResumeItemKey(item, "projects");
    fields.push(textField(`projects.${key}.projectName`, `Project ${index + 1}: name`, item.projectName));
    fields.push(textField(`projects.${key}.startDate`, `Project ${index + 1}: start date`, item.startDate, 9, "#475569"));
    fields.push(textField(`projects.${key}.endDate`, `Project ${index + 1}: end date`, item.isCurrent ? "Present" : item.endDate, 9, "#475569"));
    fields.push(textField(`projects.${key}.technologies`, `Project ${index + 1}: technologies`, item.technologies, 9, "#475569"));
    fields.push(textField(`projects.${key}.description`, `Project ${index + 1}: description`, item.description));
    fields.push(textField(`projects.${key}.links`, `Project ${index + 1}: links`, [item.liveUrl, item.repoUrl].filter(Boolean).join(" | ")));
  });

  fields.push(textField("section.skills", "Skills heading", "Skills", 12));
  (resume?.skills || []).forEach((item, index) => {
    const name = item?.name || item?.skillName || item;
    fields.push(textField(`skills.${getResumeItemKey(item, "skill")}.name`, `Skill ${index + 1}`, name));
  });

  return fields.filter(Boolean);
};

export const getResumeFieldStyle = (resume, fieldKey, defaults = {}) => {
  const fieldStyles = resume?.formatting?.fields || {};
  let legacyKey = null;
  if (fieldKey === "personal.firstName" || fieldKey === "personal.lastName") {
    legacyKey = "personal.name";
  } else if (fieldKey.endsWith(".startDate") || fieldKey.endsWith(".endDate")) {
    legacyKey = fieldKey.replace(/\.(startDate|endDate)$/, ".dates");
  } else if (fieldKey.startsWith("education.") && fieldKey.endsWith(".field")) {
    legacyKey = fieldKey.replace(/\.field$/, ".degree");
  } else if (fieldKey.startsWith("experience.") && fieldKey.endsWith(".jobTitle")) {
    legacyKey = fieldKey.replace(/\.jobTitle$/, ".title");
  } else if (fieldKey.startsWith("projects.") && fieldKey.endsWith(".projectName")) {
    legacyKey = fieldKey.replace(/\.projectName$/, ".name");
  } else if (fieldKey.startsWith("projects.") && (fieldKey.endsWith(".liveUrl") || fieldKey.endsWith(".repoUrl"))) {
    legacyKey = fieldKey.replace(/\.(liveUrl|repoUrl)$/, ".links");
  }
  const saved = fieldStyles[fieldKey] || (legacyKey ? fieldStyles[legacyKey] : null) || {};
  const fontSize = Number(saved.fontSize);
  const color = typeof saved.color === "string" && /^#[0-9a-f]{6}$/i.test(saved.color)
    ? saved.color
    : defaults.color || "#141821";

  return {
    fontSize: Number.isFinite(fontSize) && fontSize >= 8 && fontSize <= 48
      ? fontSize
      : defaults.fontSize,
    color,
  };
};

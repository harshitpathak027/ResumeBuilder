import AsyncStorage from '@react-native-async-storage/async-storage';
import { getAuthUser } from './authStorage';

const RESUMES_KEY = 'rb_resumes';

const getResumesKey = async () => {
  const user = await getAuthUser();
  return `${RESUMES_KEY}:${user?.id || 'guest'}`;
};

export const getResumes = async () => {
  const raw = await AsyncStorage.getItem(await getResumesKey());
  if (!raw) return [];
  const resumes = JSON.parse(raw);
  if (!Array.isArray(resumes)) {
    throw new Error('Stored resume data has an invalid format');
  }
  return resumes;
};

export const getResumeById = async (id) => {
  const resumes = await getResumes();
  return resumes.find((resume) => String(resume.id) === String(id)) || null;
};

export const saveResume = async (resume) => {
  if (!resume?.id) throw new Error('A resume id is required');
  const resumes = await getResumes();
  const updatedResume = { ...resume, updatedAt: new Date().toISOString() };
  const index = resumes.findIndex((item) => String(item.id) === String(resume.id));
  if (index < 0) resumes.unshift(updatedResume);
  else resumes[index] = updatedResume;
  await AsyncStorage.setItem(await getResumesKey(), JSON.stringify(resumes));
  return updatedResume;
};

export const deleteResume = async (id) => {
  const resumes = await getResumes();
  const remaining = resumes.filter((resume) => String(resume.id) !== String(id));
  await AsyncStorage.setItem(await getResumesKey(), JSON.stringify(remaining));
  return remaining;
};

export const clearResumeData = async () => {
  const user = await getAuthUser();
  const accountKey = user?.id || 'guest';
  await AsyncStorage.multiRemove([
    `${RESUMES_KEY}:${accountKey}`,
    `rb_resume_draft:${accountKey}`,
  ]);
};

export const updateResumeSection = async (id, section, value) => {
  const resume = await getResumeById(id);
  if (!resume) throw new Error('Resume not found on this device');
  return saveResume({ ...resume, [section]: value });
};

export const updateResumeFormatting = async (id, formatting) => {
  const resume = await getResumeById(id);
  if (!resume) throw new Error('Resume not found on this device');
  return saveResume({ ...resume, formatting });
};

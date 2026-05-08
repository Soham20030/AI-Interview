import axios from 'axios';

const API_BASE_URL = 'http://localhost:8000/api/v1';

export const uploadResume = async (file: File) => {
  const formData = new FormData();
  formData.append('file', file);
  
  const response = await axios.post(`${API_BASE_URL}/upload-resume`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  });
  return response.data;
};

export const generateQuestions = async (profile: any, mode: string = 'mixed') => {
  const response = await axios.post(`${API_BASE_URL}/generate-questions?interview_type=${mode}`, profile);
  return response.data;
};

export const createSession = async (profile: any, questions: any[], mode: string = 'mixed') => {
  const response = await axios.post(`${API_BASE_URL}/sessions`, {
    profile,
    questions,
    interview_mode: mode
  });
  return response.data;
};

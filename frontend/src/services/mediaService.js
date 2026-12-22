import api from './api';

export const mediaService = {
  async upload(file, entity_type, entity_id, category) {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('entity_type', entity_type);
    formData.append('entity_id', String(entity_id));
    formData.append('category', category);
    const { data } = await api.post('/media/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data;
  },

  async list(entity_type, entity_id) {
    const { data } = await api.get('/media/list', {
      params: { entity_type, entity_id },
    });
    return data;
  },

  async remove(mediaId) {
    const { data } = await api.delete(`/media/${mediaId}`);
    return data;
  },

  async fetchBlobUrl(mediaId) {
    const response = await api.get(`/media/${mediaId}/file`, {
      responseType: 'blob',
    });
    return URL.createObjectURL(response.data);
  },
};

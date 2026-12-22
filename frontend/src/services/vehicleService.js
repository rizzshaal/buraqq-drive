import api from './api';

export const vehicleService = {
  async listVehicles() {
    const { data } = await api.get('/vehicles/');
    return data;
  },
  async addVehicle(payload) {
    const { data } = await api.post('/vehicles/', payload);
    return data;
  },
  async updateVehicle(vehicleId, payload) {
    const { data } = await api.put(`/vehicles/${vehicleId}`, payload);
    return data;
  },
  async deleteVehicle(vehicleId) {
    const { data } = await api.delete(`/vehicles/${vehicleId}`);
    return data;
  },
};

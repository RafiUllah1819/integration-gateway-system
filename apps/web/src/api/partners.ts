import { apiClient } from './client';
import { Partner, CreatePartnerResponse, CreatePartnerInput, UpdatePartnerInput } from '../types';

interface ListPartnersResponse {
  data: Partner[];
}

export async function fetchPartners(): Promise<Partner[]> {
  const { data } = await apiClient.get<ListPartnersResponse>('/internal/partners');
  return data.data;
}

export async function createPartner(input: CreatePartnerInput): Promise<CreatePartnerResponse> {
  const { data } = await apiClient.post<CreatePartnerResponse>('/internal/partners', input);
  return data;
}

export async function updatePartner(
  id: string,
  input: UpdatePartnerInput,
): Promise<Partner> {
  const { data } = await apiClient.patch<Partner>(`/internal/partners/${id}`, input);
  return data;
}

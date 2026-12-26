// src/services/census_data.ts

export interface CensusItem {
  id: string;
  name: string;
  phone: string;
  address: string;
  observations: string;
  draftDepartment: string;
  gender?: string;
}

// Dados reais não ficam no código: iam junto no JavaScript público do site.
// Os cadastros oficiais estão no banco; importações usam o arquivo CSV.
export const CENSUS_DATA: CensusItem[] = [];

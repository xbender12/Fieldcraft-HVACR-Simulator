import { ApplianceDef } from '@hvac/schema';
import { CARRIER_24SCA436_DEF, CARRIER_24SCA536_DEF } from './appliances/carrierSplitAc.js';
import { PITCO_SG14_DEF } from './appliances/pitcoSg14.js';

export * from './appliances/carrierSplitAc.js';
export * from './appliances/pitcoSg14.js';
export * from './applianceRegistry.js';
export * from './faults/splitAcFaults.js';
export * from './faults/pitcoSg14Faults.js';
export * from './tickets/onboardingTickets.js';
export * from './tickets/fryerOnboardingTickets.js';
export * from './tickets/pitcoTickets.js';
export * from './tools/toolCatalog.js';
export * from './quizzes/quizBank.js';
export * from './propRegistry.js';

export const APPLIANCE_CATALOG: ApplianceDef[] = [
  CARRIER_24SCA536_DEF,
  CARRIER_24SCA436_DEF,
  PITCO_SG14_DEF
];

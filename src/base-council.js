export const BASE_POLICIES = {
  customary: { name: 'Customary dues', icon: 'scale', chronicle: 'the shires will pay their customary dues',
    description: 'Keep ordinary shire dues and local tolls in place.' },
  light: { name: 'Lighten the dues', icon: 'hand-coins', taxDelta: -2, contentmentDelta: 2, chronicle: 'the shires will owe less in dues',
    description: 'Each shire gains 2 contentment. The Crown collects 2 less silver per shire.' },
  roads: { name: 'Open the roads', icon: 'route', taxDelta: -1, chronicle: 'the Crown will open the roads to more grain carts',
    description: 'Each trade route can carry 5 more grain. The Crown collects 1 less silver per shire.' },
  levy: { name: 'Raise a levy', icon: 'coins', taxDelta: 3, contentmentDelta: -3, chronicle: 'the Crown will collect a heavier levy',
    description: 'Collect 3 extra silver per shire. Each shire loses 3 contentment.' },
};

export const BASE_ROYAL_ACTIONS = {
  visit: { name: 'Visit the shire', cost: 14, icon: 'crown',
    deed: 'set out to visit', text: 'Next season this shire gains 6 contentment and each neighboring shire loses 2. For four seasons the host contributes 3 silver to mediation. Neighboring reeves ask 2 extra.' },
  keeper: { name: 'Appoint a grain keeper', cost: 18, icon: 'wheat',
    deed: 'appointed a grain keeper for', text: 'For the next four seasons the shire holds another 8 grain back from ordinary exports. The reeve resents the appointment and asks 3 extra silver for mediation.' },
  inquiry: { name: 'Inquire into storage losses', cost: 9, icon: 'scroll-text',
    deed: 'ordered an inspection of the grain bins in', text: 'Inspect the next harvest. Salvage up to 4 grain from storage losses. Evidence of spoilage can prompt a granary hearing.' },
};

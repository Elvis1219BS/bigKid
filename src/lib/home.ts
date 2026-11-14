export const homeTarget = (addressCount: number): 'add_address' | 'search' =>
  addressCount === 0 ? 'add_address' : 'search';

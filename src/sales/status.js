// Status do ingresso: valor na API → rótulo na interface.
export const STATUS_LABELS = {
  pending: 'pendente',
  confirmed: 'confirmado',
  declined: 'recusado',
  cancelled: 'cancelado',
  refunded: 'estornado',
};

/** Status que ocupam vaga (R05). */
export const OCCUPYING = ['pending', 'confirmed'];

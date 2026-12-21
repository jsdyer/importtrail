// Build a timeline from the observed years. A blank amount must never become a zero.
import {point} from './model.mjs';

export function series(values, primary, peer, dollars) {
  const measure = dollars ? 'amount' : 'share';
  const keys = peer && peer !== primary ? [primary, peer] : [primary];
  const rows = Object.keys(values).sort().map(year => ({
    year,
    observations: keys.map(id => ({id, ...point(values,year,id)}))
  }));
  const highest = Math.max(0, ...rows.flatMap(r => r.observations.map(p => p[measure] ?? 0)));
  const unit = dollars ? Math.max(1,10**(Math.floor(Math.log10(highest || 1))-1)) :
    highest>10 ? 5 : highest>1 ? 1 : .01;
  return {rows, measure, ceiling: Math.max(1, Math.ceil(highest / unit)) * unit};
}

export function comparisonPath(code, origin, year, from, peer, dollars) {
  const query = new URLSearchParams({code, origin, year, from});
  if (peer) query.set('peer', peer);
  if (dollars) query.set('metric','cad');
  return '?' + query;
}

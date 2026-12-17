"""Reconcile the projected HS lists without publishing any additional company fields."""
from hashlib import sha256
import json


def totals(records):
    return {
        'codes':len(records),
        'labels':sum(r['description_source']=='ISED' for r in records.values()),
        'national':sum(len(r['national']) for r in records.values()),
        'origins':sum(sum(map(len,r['origins'].values())) for r in records.values()),
    }


def fingerprint(records):
    h=sha256()
    for code,r in sorted(records.items()):
        # Concentration is an independently dated HTML report.
        data=[code,r['description'],r['description_source'],r['firms'],r['national'],r['origins']]
        h.update(json.dumps(data,sort_keys=True,separators=(',',':'),ensure_ascii=False).encode())
        h.update(b'\n')
    return h.hexdigest()


def receipt(records, counts):
    result={'counts':totals(records),'files':counts,'list_sha256':fingerprint(records)}
    verify(records,result)
    return result


def verify(records, evidence):
    if totals(records)!=evidence['counts'] or fingerprint(records)!=evidence['list_sha256']:
        raise ValueError('Stored chapter files do not match the verified importer edition')
    for key in ('labels','national','origins'):
        layer=evidence['files'][key]
        if layer['rows'] != layer['excluded']+layer['repeated']+evidence['counts'][key]:
            raise ValueError('Unaccounted workbook rows in '+key)


def check_coverage(previous, current):
    # The description file alone can keep product counts high after losing a list.
    for code,prior in previous.items():
        if code not in current:
            raise ValueError('Previously retained product disappeared: '+code)
        row=current[code]
        if prior['description_source']=='ISED' and row['description_source']!='ISED':
            raise ValueError('Previously published description disappeared: '+code)
        for country, refs in [('',prior['national']), *prior['origins'].items()]:
            now=row['origins'].get(country,[]) if country else row['national']
            if len(now)<len(refs):
                raise ValueError(f'Check smaller previously captured list for {code} {country or "national"}')
            old={tuple(prior['firms'][i]) for i in refs}
            updated={tuple(row['firms'][i]) for i in now}
            if old-updated:
                raise ValueError(f'Check changed previously captured identities for {code} {country or "national"}')

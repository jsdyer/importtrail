"""Flag changes to the reviewed CBSA document without replacing examples."""
from hashlib import sha256
from urllib.request import urlopen
from http.client import HTTPException

URL='https://www.cbsa-asfc.gc.ca/publications/dm-md/pdf/d17-5-2-eng.pdf'
EXPECTED='27ca8ab86d6b8d66e605b6141bd6217a0273f8492a9dbc366a990b97a067ac4f'

if __name__=='__main__':
    try:
        with urlopen(URL,timeout=35) as response:
            digest=sha256(response.read(3000000)).hexdigest()
        if digest!=EXPECTED:
            print('::warning::Review the customs security example. The CBSA PDF changed.')
        else:
            print('Reviewed CBSA PDF matched.')
    except (OSError,HTTPException):
        print('::warning::Could not check the CBSA PDF. Verify customs security rules manually.')

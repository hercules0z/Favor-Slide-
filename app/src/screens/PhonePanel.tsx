import { toDataURL } from 'qrcode';
import { useEffect, useState } from 'react';
import type { PhoneAddress, usePhone } from '../phone/usePhone';
import { t } from '../languages';

/** Connects a phone as microphone and remote. */
export function PhonePanel({ phone }: { phone: ReturnType<typeof usePhone> }) {
  const { addresses, isHere, problem, open, close } = phone;
  return (
    <section className="panel" aria-label={t('Phone')}>
      <h2>{t('Phone')}</h2>
      {isHere ? (
        <p>{t('Your phone is connected. Use it as a remote, or turn on its microphone there.')}</p>
      ) : addresses ? (
        <Invitation addresses={addresses} />
      ) : (
        <p>{t('Use your phone as a wireless microphone and remote.')}</p>
      )}
      {problem && <p role="alert">{problem}</p>}
      <button type="button" className="button navy" onClick={addresses ? close : () => void open()}>
        {addresses ? t('Disconnect phone') : t('Connect a phone')}
      </button>
    </section>
  );
}

function Invitation({ addresses }: { addresses: PhoneAddress[] }) {
  const [url, setUrl] = useState(addresses[0].url);
  const [picture, setPicture] = useState('');
  useEffect(() => {
    void toDataURL(url, { margin: 2, width: 280, errorCorrectionLevel: 'M' }).then(setPicture);
  }, [url]);

  return (
    <>
      <ol>
        <li>{t('Put the phone on the same Wi-Fi as this laptop.')}</li>
        <li>{t('Point its camera at this code and open the link.')}</li>
        <li>
          {t('The phone warns that the page is not private. That is because it talks straight to this laptop. Choose Advanced (or Show details), then continue.')}
        </li>
      </ol>
      {picture && <img className="qr" src={picture} alt={t('Code that opens the phone page')} data-url={url} />}
      {addresses.length > 1 && (
        <label className="network">
          {t('Network')}
          <select value={url} onChange={(event) => setUrl(event.target.value)}>
            {addresses.map((address) => (
              <option key={address.url} value={address.url}>
                {address.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <p>
        {t('Page does not open? If Windows asks about network access, allow it. Some school Wi-Fi keeps devices apart: use your phone’s hotspot instead.')}
      </p>
    </>
  );
}

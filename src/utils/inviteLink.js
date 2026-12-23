// Paylaşılan kod 8, e-postayla giden eski davet kodu 16 karakterdir.
const VALID_LENGTHS = [8, 16];

// Kullanıcı kodu, boşluklu/tireli halini ya da linkin tamamını yapıştırabilir.
export const normalizeInviteCode = (value) => {
  const text = String(value ?? '').trim();
  const fromLink = text.match(/\/davet\/([^/?#\s]+)/i)?.[1] ?? text.match(/[?&]token=([^&#\s]+)/i)?.[1];
  return (fromLink ?? text).replace(/[^a-z0-9]/gi, '').toUpperCase();
};

export const isInviteCode = (value) => VALID_LENGTHS.includes(normalizeInviteCode(value).length);

export const formatInviteCode = (value) => normalizeInviteCode(value).replace(/(.{4})(?=.)/g, '$1 ');

export const buildInviteMessage = ({ link, code, groupName, groupType, language = 'tr' }) => {
  const isTrip = String(groupType ?? '').toLowerCase() === 'trip';
  const name = String(groupName ?? '').trim();
  if (language === 'en') {
    return `Join ${name ? `our "${name}" group` : 'our group'} on Roomora! Let's track ${isTrip ? 'our trip' : 'rent, bills and shared'} expenses together.\n\n${link}\n\nInvite code: ${formatInviteCode(code)}`;
  }
  return `Roomora'da ${name ? `"${name}" grubumuza` : 'grubumuza'} katıl! ${isTrip ? 'Gezi harcamalarını' : 'Kira, fatura ve ortak harcamaları'} birlikte takip edelim.\n\n${link}\n\nDavet kodu: ${formatInviteCode(code)}`;
};

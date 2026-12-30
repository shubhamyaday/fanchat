// Who runs Fanchat, and the public pages. They describe what the app does today: when that changes (payments, say),
// change them here and raise private.terms() in a new database migration, so everyone is asked to accept again.
export const OPERATOR = 'Billion People Technologies Pvt. Ltd.', CONTACT = 'Shubham Yadav', EMAIL = 'support@fanchat.com', UPDATED = '30 December 2026';
export type Block = string | { h: string } | { li: string[] };
export const PAGES: Record<'privacy' | 'terms' | 'child-safety', { title: string; body: Block[] }> = {
  privacy: { title: 'Privacy policy', body: [
    `${OPERATOR} runs Fanchat. This page says what we collect, why, who sees it and how to have it erased. We don't sell your data, show ads or use tracking tools.`,
    { h: 'What we collect' }, { li: [
      'Your account: email, name, username and password. Passwords are stored scrambled, so we can\'t read them. Hosts can add a topic, a description and a picture.',
      'Your lines and calls: which lines you join, the question you write, and when calls happened.',
      'Photos: one picture of both people, taken at the end of a finished call.',
      'Safety: people you block, and reports you send or that are about you.',
      'Alerts: if you turn them on, an address for your phone so we can reach it.',
      'Connection details: your network (IP) address and basic device details, used to connect calls and stop abuse.' ] },
    { h: 'Camera and microphone' }, 'We use them only for your calls and the camera check before a call. We don\'t record calls. Video and sound pass through our video provider, Agora, so the two of you can talk. We save only the photo at the end.',
    { h: 'Who can see what' }, { li: [
      'Everyone: a host\'s name, username, picture, topic, description and the length of their line.',
      'The host you queue for: your name, username and question.',
      'The person you called: the photo. They can save and share it, and we can\'t take back copies they\'ve saved.',
      'Our safety team: reports, with the names, usernames and question involved.',
      'Companies that help us run Fanchat: Supabase (accounts, lines and photos), Agora (video calls), and Expo with Google or Apple (alerts).',
      'Authorities: when the law requires it, or to protect someone from serious harm.' ] },
    { h: 'How long we keep it' }, { li: [
      'Your question is erased when you leave the line, or within two days of the call, unless there is a photo. Then it stays with the photo.',
      'Your account and photos stay until you delete your account. Either person deleting their account removes the shared photo for both.',
      'Reports are kept for up to one year after we close them, even if the reported account is deleted, so that banned people can\'t simply start again.',
      'Backups may contain deleted data for a short time until they are replaced.' ] },
    { h: 'Your choices' }, `You can change your details or delete your account in the app at any time. To get a copy of your data, correct it, withdraw your consent or make a complaint, write to ${CONTACT} at ${EMAIL}. If you're in India, you can also complain to the Data Protection Board of India.`,
    { h: 'Age' }, 'Fanchat is only for people aged 18 or over. If we learn that someone is younger, we delete their account.',
    { h: 'Where data is kept' }, 'Our providers may keep or process data outside your country.',
    { h: 'Changes' }, 'If we change this policy in a way that matters, the app will ask you to accept it again.' ] },
  terms: { title: 'Terms of use', body: [
    `These terms are an agreement between you and ${OPERATOR}, which runs Fanchat. By creating an account you accept them.`,
    { h: 'Who can use Fanchat' }, 'You must be 18 or over. Use your own account, keep your password private, and don\'t pretend to be someone else. Hosts must be the person they say they are, or be authorised by them.',
    { h: 'What isn\'t allowed' }, { li: [
      'Any sexual content, contact or exploitation involving anyone under 18.', 'Nudity or sexual content of any kind.', 'Harassment, threats, hate, or encouraging violence or self-harm.',
      'Sharing someone\'s private information.', 'Spam, scams or selling anything illegal.', 'Recording or sharing a call without the other person\'s permission.', 'Trying to break, overload or get around the app.' ] },
    { h: 'Lines and calls' }, 'Joining a line is free. Hosts choose when to go live and when to stop, so a place in line isn\'t a promise of a call. Either person can end a call at any time.',
    { h: 'Photos' }, 'By finishing a call you agree to one photo of you both being taken and given to both of you. To avoid it, leave before the countdown ends. Don\'t use the photo to suggest that the other person supports a product, party or cause.',
    { h: 'What you write and show' }, 'It stays yours. You let us store and show it only as needed to run Fanchat.',
    { h: 'Reports and enforcement' }, `You can report or block anyone in the app. We review reports and may remove content, or suspend or close accounts that break these terms. If you think we got it wrong, write to ${EMAIL}.`,
    { h: 'Our responsibility' }, 'We work to keep Fanchat running and safe, but we can\'t promise that it will always be available or free of faults, and we aren\'t responsible for what other users say or do. Nothing here limits rights that the law doesn\'t allow to be limited.',
    { h: 'Ending this agreement' }, 'You can stop at any time by deleting your account.', { h: 'Law' }, 'These terms follow the laws of India.' ] },
  'child-safety': { title: 'Child safety standards', body: [
    `Fanchat, run by ${OPERATOR}, has zero tolerance for child sexual abuse and exploitation (CSAE).`,
    { h: 'What is banned' }, { li: ['Any child sexual abuse material (CSAM), including drawn or computer-made images.', 'Grooming, sexual messages to or about a child, sextortion and trafficking.', 'Any use of Fanchat by people under 18.'] },
    { h: 'How to report it' }, `In the app, tap the flag on a call, or Report on someone's page or beside a fan, and choose "Involves someone under 18". These reports go to the top of our safety team's list. You can also write to ${EMAIL}.`,
    'If a child is in danger now, call the police. In India, call 112, or Childline on 1098. You can report online material at cybercrime.gov.in.',
    { h: 'What we do' }, { li: ['We review these reports first and suspend accounts involved.', 'We remove abuse material when we learn of it, and report it to the authorities as the law requires.', 'We keep the records that the law tells us to keep.'] },
    { h: 'Contact for child safety' }, `${CONTACT}, ${EMAIL}.` ] },
};

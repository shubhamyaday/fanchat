// Black on white. Color comes from two places only: people's pictures, and the paper of each host's ticket.
export const C = { ink: '#000000', white: '#ffffff', wall: '#e8e8e6', rule: '#d4d4d2', mute: '#595959', red: '#d1220f' };
// One family in two widths, like the lettering on counter tickets.
export const F = { display: 'SofiaSansExtraCondensed_800ExtraBold', body: 'SofiaSans_400Regular', mid: 'SofiaSans_600SemiBold', bold: 'SofiaSans_700Bold' };
const papers = ['#f6b3c2', '#a5cbee', '#f5d547', '#a9d6a1', '#f4a261'];
export const paper = (who: { color: number }) => papers[who.color % papers.length];

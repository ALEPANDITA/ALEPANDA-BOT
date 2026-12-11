const C = (h) => String.fromCodePoint(h);
const Deco = {
header: (t) => C(0x2554) + C(0x2550) + ' *' + t + '*',
item: (t) => C(0x25B8) + ' ' + t,
quote: (t) => '> ' + t,
errorLine: (t) => C(0x274C) + ' ' + t,
usageError: (msg, cmds, prefix) => C(0x26A0) + ' ' + msg + (cmds && cmds.length ? '\n\nUso:\n' + cmds.map((c) => '  ' + (prefix || '.') + c).join('\n') : '')
};
module.exports = { Deco };

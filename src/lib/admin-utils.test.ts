import assert from 'node:assert/strict';
import { UserError, optionsToText, parseOptions, parsePhones, parsePriceKop, phoneHref, slugify } from './admin-utils';
import { PERMS, can, isStaff, type Perm } from './permissions';

assert.equal(slugify('Нежный букет «Весна»'), 'nezhnyy-buket-vesna'); assert.equal(slugify('!!!'), 'tovar'); assert.equal(slugify('Роза 60 см'), 'roza-60-sm');
assert.ok(slugify('а'.repeat(200)).length <= 60);
assert.equal(parsePriceKop('2 500'), 250000); assert.equal(parsePriceKop('2500,5'), 250050); assert.equal(parsePriceKop('1299.99'), 129999); assert.equal(parsePriceKop('  '), null); assert.equal(parsePriceKop('0'), 0);
for (const bad of ['abc', '-5', '12,345', '1e3', '2000000']) assert.throws(() => parsePriceKop(bad), UserError);
assert.deepEqual(parseOptions('Подарочная упаковка | +300\nБез упаковки\n\nСкидка | −50'), [{ name: 'Подарочная упаковка', priceDeltaKop: 30000 }, { name: 'Без упаковки', priceDeltaKop: 0 }, { name: 'Скидка', priceDeltaKop: -5000 }]);
assert.equal(optionsToText(parseOptions('А | 300')), 'А | 300'); assert.throws(() => parseOptions('А | б | в'), UserError); assert.throws(() => parseOptions('А | abc'), UserError);
assert.equal(parseOptions(Array.from({ length: 20 }, (_, i) => `o${i}`).join('\n')).length, 20); assert.throws(() => parseOptions(Array.from({ length: 21 }, (_, i) => `o${i}`).join('\n')), UserError);
assert.equal(phoneHref('+7 (3952) 43-43-47'), '+73952434347'); assert.equal(phoneHref('8 911 433-27-93'), '+79114332793'); assert.equal(phoneHref('9114332793'), '+79114332793'); assert.equal(phoneHref('123'), null);
assert.deepEqual(parsePhones('+7 911 433-27-93\n\n8 914 918-06-16'), ['+7 911 433-27-93', '8 914 918-06-16']); assert.throws(() => parsePhones('нет'), UserError);

// Права: менеджер не правит товары и не видит клиентов; бонусные правила и роли — только владелец; покупатель ничего не может.
assert.ok(can('manager', 'orders.manage') && can('manager', 'products.stock'));
for (const p of ['products.edit', 'products.delete', 'users.view', 'bonuses.adjust', 'settings.content', 'settings.bonus', 'staff.manage', 'stores.manage'] as Perm[]) assert.ok(!can('manager', p), `manager ${p}`);
assert.ok(can('admin', 'products.edit') && can('admin', 'bonuses.adjust') && !can('admin', 'settings.bonus') && !can('admin', 'staff.manage'));
for (const p of Object.keys(PERMS) as Perm[]) { assert.ok(can('owner', p)); assert.ok(!can('customer', p)); assert.ok(!can(null, p)); assert.ok(!can('hacker', p)); }
assert.ok(isStaff('owner') && !isStaff('customer') && !isStaff(undefined));
console.log('admin-utils и permissions: все проверки пройдены');

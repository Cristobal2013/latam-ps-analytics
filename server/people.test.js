import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matchesPerson, projectsForPerson, personMonths, samePerson } from '../src/lib/people.js';
import { isIncomplete, missingHours, incompleteWeeks, dominantMonth } from '../src/lib/weekly.js';

test('Salesforce names match the utilization report format', () => {
  assert.ok(matchesPerson('Vinicius Franca', 'Franca, Vinicius da Silva'));
  assert.ok(matchesPerson('ramon decarvalho', 'de Carvalho, Ramon'));
  assert.ok(matchesPerson('José Pérez', 'Perez Soto, Jose'));
  assert.ok(!matchesPerson('Rodrigo Gutierrez', 'Benalcazar Gutierrez, Diego F'));
  assert.ok(!matchesPerson('Gutierrez', 'Benalcazar Gutierrez, Diego F')); // un solo nombre no alcanza
  assert.ok(!matchesPerson('', 'Anyone, A'));
});

test('projects for a person, with roles and a tiebreak by first name', () => {
  const projects = [
    { id: '1', accountName: 'B', projectState: 'On Hold', projectOwner: 'Ana Soto' },
    { id: '2', accountName: 'A', projectState: 'Active', solutionsConsultant: 'Ana Soto', technicalResource: 'Ana Soto' },
    { id: '3', accountName: 'C', projectState: 'Active', solutionsConsultant: 'Andres Tapia' },
    { id: '4', accountName: 'D', projectState: 'Active', projectOwner: 'Someone Else' },
  ];
  const ana = projectsForPerson(projects, 'Soto Rojas, Ana Maria');
  assert.deepEqual(ana.map(x => x.project.id), ['2', '1']); // activos primero
  assert.deepEqual(ana[0].roles, ['Cloud solution consultant', 'SAP technical consultant']);

  const all = ['Tapia Benavides, Mario Andres', 'Tapia Jarpa, Andres Raimundo'];
  assert.deepEqual(projectsForPerson(projects, 'Tapia Jarpa, Andres Raimundo', all).map(x => x.project.id), ['3']);
  assert.deepEqual(projectsForPerson(projects, 'Tapia Benavides, Mario Andres', all), []);
});

test('a person month by month, matched by email or by name', () => {
  const entries = [
    { employee: 'Ana', email: 'ana@x', month: '2026-10', billableHours: 120, availableHours: 150, targetHours: 112.5, hours: 170, utilizationTargetPct: 0.75 },
    { employee: 'Ana', month: '2026-09', billableHours: 90, availableHours: 150, targetHours: 112.5, hours: 160, utilizationTargetPct: 0.75 },
    { employee: 'Bob', email: 'bob@x', month: '2026-10', billableHours: 1, availableHours: 150, targetHours: 100, hours: 160 },
  ];
  const months = personMonths(entries, { employee: 'Ana', email: 'ana@x' });
  assert.deepEqual(months.map(m => m.month), ['2026-09', '2026-10']);
  assert.equal(months[1].util, 80);
  assert.equal(months[0].attainment, 80);
  assert.equal(months[1].targetUtil, 75);
  assert.ok(samePerson({ employee: 'X', email: 'a@x' }, { employee: 'Y', email: 'a@x' }));
  assert.ok(!samePerson({ employee: 'X', email: 'a@x' }, { employee: 'X', email: 'b@x' }));
});

test('incomplete timecards: under 90% of the work week', () => {
  assert.ok(!isIncomplete({ days: 5, t: 40 }));
  assert.ok(!isIncomplete({ days: 5, t: 36 }));      // justo 90%
  assert.ok(isIncomplete({ days: 5, t: 35.5 }));
  assert.ok(!isIncomplete({ days: 2, t: 16 }));      // semana parcial: 2 días
  assert.ok(isIncomplete({ days: 2, t: 8 }));
  assert.ok(!isIncomplete(null));
  assert.equal(missingHours({ days: 5, t: 24 }), 16);
  assert.equal(missingHours({ days: 5, t: 39 }), 0);
  const row = { cells: { a: { days: 5, t: 24 }, b: { days: 5, t: 40 }, c: { days: 3, t: 20 } } };
  assert.deepEqual(incompleteWeeks(row, ['a', 'b', 'c', 'd']), { list: [{ week: 'a', missing: 16 }, { week: 'c', missing: 4 }], missing: 20 });
});

test('the month of a file comes from most of its dates', () => {
  assert.equal(dominantMonth(['2026-10-01', '2026-10-02', '2026-09-30', null]), '2026-10');
  assert.equal(dominantMonth([]), null);
});

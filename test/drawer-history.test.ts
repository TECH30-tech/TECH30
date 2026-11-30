// Browser Back and the profile edit drawer, against a fake history stack.
import assert from 'node:assert/strict';
import test from 'node:test';
import { createDrawerHistory } from '@/app/profile/drawerHistory';

const tick = () => new Promise((resolve) => setImmediate(resolve));

/** A member on /profile, having arrived from the previous page. */
function setup() {
  const stack: ({ t30Drawer?: boolean; page: string } | null)[] = [{ page: 'previous' }, { page: 'profile' }];
  let index = 1;
  let listener = () => {};
  const traversals: number[] = [];
  const open = createDrawerHistory({
    history: {
      get state() {
        return stack[index];
      },
      pushState(data: { t30Drawer?: boolean }) {
        stack.splice(index + 1, Infinity, { ...data, page: stack[index]!.page });
        index += 1;
      },
      // Asynchronous, as in a browser.
      back() {
        traversals.push(-1);
        setImmediate(() => {
          index -= 1;
          listener();
        });
      },
    },
    addEventListener: (_type, next) => (listener = next),
  });

  // What EditDrawer does: stay open only while there are changes.
  const drawer = { isOpen: false, dirty: false, asked: false, close: () => {} };
  const openDrawer = () => {
    drawer.isOpen = true;
    drawer.asked = false;
    const release = open(() => {
      if (drawer.dirty) {
        drawer.asked = true;
        return true;
      }
      drawer.close();
      return false;
    });
    drawer.close = () => {
      drawer.isOpen = false;
      release();
    };
  };
  const pressBack = async () => {
    index -= 1;
    listener();
    await tick();
    await tick();
  };
  const where = () => ({ page: stack[index]!.page, entry: index, onDrawerEntry: Boolean(stack[index]!.t30Drawer) });

  return { open, openDrawer, drawer, pressBack, where, traversals };
}

const DRAWER = { page: 'profile', entry: 2, onDrawerEntry: true };
const PROFILE = { page: 'profile', entry: 1, onDrawerEntry: false };
const PREVIOUS = { page: 'previous', entry: 0, onDrawerEntry: false };

test('opening pushes exactly one entry', () => {
  const { openDrawer, where } = setup();
  openDrawer();
  assert.deepEqual(where(), DRAWER);
});

test('clean Back closes the drawer and stays on the page', async () => {
  const { openDrawer, drawer, pressBack, where, traversals } = setup();
  openDrawer();
  await pressBack();
  assert.equal(drawer.isOpen, false);
  assert.deepEqual(where(), PROFILE);
  assert.equal(traversals.length, 0, 'went back a second time');
  await pressBack();
  assert.deepEqual(where(), PREVIOUS);
});

test('dirty Back keeps the drawer, asks, and pushes the entry again, every time', async () => {
  const { openDrawer, drawer, pressBack, where } = setup();
  openDrawer();
  drawer.dirty = true;
  for (let press = 0; press < 3; press += 1) {
    drawer.asked = false;
    await pressBack();
    assert.equal(drawer.isOpen, true);
    assert.equal(drawer.asked, true);
    assert.deepEqual(where(), DRAWER);
  }
});

for (const [how, dirty] of [
  ['Save', true],
  ['Esc', false],
  ['Discard', true],
] as const) {
  test(`${how} then Back leaves the page with one press`, async () => {
    const { openDrawer, drawer, pressBack, where, traversals } = setup();
    openDrawer();
    drawer.dirty = dirty;
    drawer.close();
    await tick();
    await tick();
    assert.deepEqual(where(), PROFILE);
    assert.deepEqual(traversals, [-1]);
    await pressBack();
    assert.deepEqual(where(), PREVIOUS);
  });
}

test('an immediate unmount and remount (React strict mode) keeps one entry', async () => {
  const { open, where, traversals } = setup();
  const onBack = () => false;
  open(onBack)();
  open(() => false);
  await tick();
  assert.deepEqual(where(), DRAWER);
  assert.equal(traversals.length, 0);
});

test('reopening before the old entry is gone leaves the new drawer open', async () => {
  const { openDrawer, drawer, where } = setup();
  openDrawer();
  drawer.close();
  await Promise.resolve(); // back() requested, popstate not yet delivered
  openDrawer();
  await tick();
  await tick();
  assert.equal(drawer.isOpen, true);
  assert.deepEqual(where(), DRAWER);
});

test('repeated open and close does not pile up entries', async () => {
  const { openDrawer, drawer, pressBack, where } = setup();
  for (let round = 0; round < 3; round += 1) {
    openDrawer();
    assert.deepEqual(where(), DRAWER);
    drawer.close();
    await tick();
    await tick();
  }
  await pressBack();
  assert.deepEqual(where(), PREVIOUS);
});

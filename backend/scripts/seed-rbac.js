/* eslint-disable no-console */
// CommonJS to run under Node without ESM flag
try { require('dotenv').config(); } catch (_) {}
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient({ log: ['warn', 'error'] });

const PERMISSION_DEFINITIONS = [
  { name: 'pos.terminals.read', label: 'POS - View terminals' },
  { name: 'pos.terminals.manage', label: 'POS - Manage terminals' },
  { name: 'pos.sessions.read', label: 'POS - View sessions' },
  { name: 'pos.sessions.open', label: 'POS - Open sessions' },
  { name: 'pos.sessions.close', label: 'POS - Close sessions' },
  { name: 'pos.sessions.override', label: 'POS - Override or reopen sessions' },
  { name: 'pos.drafts.manage', label: 'POS - Manage drafts' },
  { name: 'pos.sales.read', label: 'POS - View sales' },
  { name: 'pos.sales.create', label: 'POS - Create sales' },
  { name: 'pos.sales.retrieve', label: 'POS - Retrieve sales' },
  { name: 'pos.preSales.read', label: 'POS - View pre-sales' },
  { name: 'pos.preSales.manage', label: 'POS - Manage pre-sales' },
  { name: 'pos.reports.read', label: 'POS - View reports' },
  { name: 'rbac.manage', label: 'Administer roles and permissions' }
];

const DEFAULT_ROLE_ASSIGNMENTS = {
  admin: {
    label: 'Administrator',
    description: 'Full access to the system.',
    permissions: PERMISSION_DEFINITIONS.map((p) => p.name)
  },
  manager: {
    label: 'Store Manager',
    description: 'Manages POS operations and terminals.',
    permissions: [
      'pos.terminals.read',
      'pos.terminals.manage',
      'pos.sessions.read',
      'pos.sessions.open',
      'pos.sessions.close',
      'pos.sessions.override',
      'pos.drafts.manage',
      'pos.sales.read',
      'pos.sales.create',
      'pos.sales.retrieve',
      'pos.preSales.read',
      'pos.preSales.manage',
      'pos.reports.read'
    ]
  },
  analyst: {
    label: 'POS Analyst',
    description: 'Consults sales and assists with pre-sales.',
    permissions: [
      'pos.terminals.read',
      'pos.sessions.read',
      'pos.drafts.manage',
      'pos.sales.read',
      'pos.sales.retrieve',
      'pos.preSales.read',
      'pos.reports.read'
    ]
  },
  viewer: {
    label: 'POS Viewer',
    description: 'Read-only access to POS information.',
    permissions: [
      'pos.terminals.read',
      'pos.sessions.read',
      'pos.sales.read',
      'pos.sales.retrieve',
      'pos.preSales.read',
      'pos.reports.read'
    ]
  }
};

async function upsertPermissions() {
  for (const p of PERMISSION_DEFINITIONS) {
    // eslint-disable-next-line no-await-in-loop
    await prisma.permission.upsert({
      where: { name: p.name },
      create: { name: p.name, label: p.label },
      update: { label: p.label }
    });
  }
}

async function upsertRoleWithPermissions(name, config) {
  const role = await prisma.roleDefinition.upsert({
    where: { name },
    create: { name, label: config.label, description: config.description },
    update: { label: config.label, description: config.description }
  });

  const permissions = await prisma.permission.findMany({
    where: { name: { in: config.permissions } },
    select: { id: true, name: true }
  });
  const ids = permissions.map((x) => x.id);

  await prisma.rolePermission.deleteMany({ where: { roleId: role.id, permissionId: { notIn: ids } } });
  if (ids.length) {
    await prisma.rolePermission.createMany({
      data: ids.map((permissionId) => ({ roleId: role.id, permissionId })),
      skipDuplicates: true
    });
  }

  return role;
}

async function upsertUsers() {
  const users = [
    { email: 'admin@example.com', name: 'Admin', role: 'admin', password: 'Admin123!' },
    { email: 'analyst@example.com', name: 'Analyst', role: 'analyst', password: 'Analyst123!' },
    { email: 'viewer@example.com', name: 'Viewer', role: 'viewer', password: 'Viewer123!' }
  ];
  const SALT_ROUNDS = 10;

  for (const u of users) {
    // eslint-disable-next-line no-await-in-loop
    const existing = await prisma.user.findUnique({ where: { email: u.email } });
    if (existing) continue;
    const passwordHash = await bcrypt.hash(u.password, SALT_ROUNDS);
    // eslint-disable-next-line no-await-in-loop
    await prisma.user.create({
      data: { email: u.email, name: u.name, role: u.role, passwordHash }
    });
  }
}

async function assignUserRoles() {
  const roles = await prisma.roleDefinition.findMany();
  const roleByName = new Map(roles.map((r) => [r.name, r]));
  const targets = [
    { email: 'admin@example.com', roles: ['admin'] },
    { email: 'analyst@example.com', roles: ['analyst'] },
    { email: 'viewer@example.com', roles: ['viewer'] }
  ];

  for (const t of targets) {
    // eslint-disable-next-line no-await-in-loop
    const user = await prisma.user.findUnique({ where: { email: t.email } });
    if (!user) continue;
    const roleIds = t.roles.map((r) => roleByName.get(r)?.id).filter(Boolean);
    if (roleIds.length === 0) continue;
    // eslint-disable-next-line no-await-in-loop
    await prisma.userRole.deleteMany({ where: { userId: user.id, roleId: { notIn: roleIds } } });
    // eslint-disable-next-line no-await-in-loop
    await prisma.userRole.createMany({
      data: roleIds.map((roleId) => ({ userId: user.id, roleId })),
      skipDuplicates: true
    });
  }
}

async function main() {
  console.log('Seeding permissions and roles...');
  await upsertPermissions();
  for (const [name, cfg] of Object.entries(DEFAULT_ROLE_ASSIGNMENTS)) {
    // eslint-disable-next-line no-await-in-loop
    await upsertRoleWithPermissions(name, cfg);
  }
  console.log('Seeding users...');
  await upsertUsers();
  console.log('Assigning user roles...');
  await assignUserRoles();
  console.log('Seed RBAC completed.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

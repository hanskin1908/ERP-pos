import logger from '../../config/logger';
import { prisma } from '../../shared/prisma';
import type {
  CreateCustomerInput,
  LogInteractionInput,
  UpdateCustomerInput
} from './crm.schema';

export const createCustomer = async (input: CreateCustomerInput) => {
  const customer = await prisma.customer.create({
    data: input
  });

  logger.info({ customerId: customer.id }, 'Customer created');

  return customer;
};

export const updateCustomer = async (customerId: string, input: UpdateCustomerInput) => {
  const customer = await prisma.customer.update({
    where: { id: customerId },
    data: input
  });

  return customer;
};

export const listCustomers = async () => {
  return prisma.customer.findMany({
    include: {
      salesOrders: true,
      interactions: {
        orderBy: {
          createdAt: 'desc'
        },
        take: 5
      }
    },
    orderBy: {
      createdAt: 'desc'
    }
  });
};

export const logInteraction = async (input: LogInteractionInput, userId?: string) => {
  const interaction = await prisma.interaction.create({
    data: {
      ...input,
      userId
    }
  });

  return interaction;
};

export const listInteractions = async (customerId?: string) => {
  return prisma.interaction.findMany({
    where: {
      customerId
    },
    orderBy: {
      createdAt: 'desc'
    },
    include: {
      user: {
        select: {
          id: true,
          name: true
        }
      },
      customer: {
        select: {
          id: true,
          name: true
        }
      }
    }
  });
};

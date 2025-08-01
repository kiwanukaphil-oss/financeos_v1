import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

export default prisma;

// Test connection function
export const testConnection = async () => {
  try {
    await prisma.$connect();
    console.log("✅ Database connected successfully");
    return true;
  } catch (error) {
    console.error("❌ Database connection failed:", error);
    return false;
  }
};

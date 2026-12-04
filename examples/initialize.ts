import { IDaaSCredentialProviderFactory } from '@cloud-idaas/core-sdk';
import { createAwsCredentialsProvider } from '@cloud-idaas/akless-aws-adapter';

async function main() {
  await IDaaSCredentialProviderFactory.init();
  try {
    // For the PAM default, call createAwsCredentialsProvider(roleId).
    const credentials = createAwsCredentialsProvider(
      process.env.IDAAS_ROLE_EXTERNAL_ID || 'role-id',
      { durationSeconds: 1800 },
    );
    try {
      await credentials();
    } finally {
      credentials.close();
    }
  } finally {
    await IDaaSCredentialProviderFactory.close();
  }
}
main().catch((error) => {
  console.error(error instanceof Error ? error.message : 'SDK call failed');
  process.exitCode = 1;
});

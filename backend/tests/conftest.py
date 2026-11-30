import os

# Provide deterministic synthetic test defaults so backend.core.config.Settings
# can be instantiated in isolated unit tests without external credentials.
_TEST_ENV_DEFAULTS = {
    "MONGODB_URI": "mongodb://localhost:27017",
    "AWS_ACCESS_KEY_ID": "test-aws-key",
    "AWS_SECRET_ACCESS_KEY": "test-aws-secret",
    "S3_BUCKET_NAME": "test-loanflow-bucket",
    "GOOGLE_CLIENT_ID": "test-google-client-id",
    "JWT_SECRET": "test-jwt-secret-key",
    "TAVILY_API_KEY": "tvly-test-key",
    "TAX_ID_HMAC_SECRET": "test-hmac-secret-for-loanflow",
}

for k, v in _TEST_ENV_DEFAULTS.items():
    os.environ.setdefault(k, v)

# Place your SSL certificates here:
#   fullchain.pem
#   privkey.pem
#
# Use Let's Encrypt (Certbot) for free production certs:
#   certbot certonly --nginx -d swahilidishes.co.ke -d www.swahilidishes.co.ke
#
# For local development, generate self-signed:
#   openssl req -x509 -nodes -days 365 -newkey rsa:2048 \
#     -keyout privkey.pem -out fullchain.pem \
#     -subj "/CN=localhost"
#
# NEVER commit real certificate files to git.

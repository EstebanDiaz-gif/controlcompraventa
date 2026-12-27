#!/bin/sh
# Genera las reglas del paso B (stock solo para el equipo) a partir de firestore.rules (paso A).
set -e
sed 's/allow read: if isMember(sid) || catalogReadsStock(sid);/allow read: if isMember(sid);/' "${1:-../firestore.rules}" > "${2:-firestore.paso-b.rules}"
grep -q "allow read: if isMember(sid);" "${2:-firestore.paso-b.rules}"
! grep -q "catalogReadsStock(sid);" "${2:-firestore.paso-b.rules}"
echo "Reglas del paso B: ${2:-firestore.paso-b.rules}"

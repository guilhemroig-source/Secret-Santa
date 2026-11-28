# 🎅 Secret Santa

Petite appli web pour organiser des tirages de Secret Santa. Elle n'a pas besoin de serveur : tout tient dans `index.html`, `style.css`, `app.js` et `draw.js`.

## Fonctionnalités

- **Plusieurs Secret Santa en parallèle** (famille, amis, travail…)
- Participants (email facultatif), **date**, **budget** et **message** pour tout le monde
- **Exclusions** : « A ↔ B ne se tirent pas » (couples) ou « A → B n'offre pas à » (le tirage de l'an dernier)
- **Liens secrets individuels** : chacun ouvre son lien et découvre uniquement la personne à qui il offre. Envoi par copier-coller, partage mobile (WhatsApp, SMS…) ou email
- **Mode soirée** : un seul téléphone qui passe de main en main
- Résultats cachés à l'organisateur (révélation volontaire seulement)
- Sauvegarde / restauration dans un fichier JSON

## Utilisation

Ouvrez `index.html` dans un navigateur, ou publiez le dépôt sur **GitHub Pages**
(Settings → Pages → Deploy from branch) pour obtenir une adresse à partager.

> Pour que les liens envoyés fonctionnent chez les autres, l'appli doit être
> en ligne (GitHub Pages). Un lien `file://` ne marche que sur votre ordinateur.

Les données restent dans le navigateur de l'organisateur (localStorage).
Le résultat est stocké dans le lien lui-même, sous une forme brouillée :
on ne le lit pas d'un coup d'œil, mais ce n'est pas un vrai chiffrement.

## Envoi des emails (Brevo + Netlify)

Le bouton **« Envoyer les emails »** envoie à chaque participant son lien secret
via [Brevo](https://www.brevo.com). L'envoi passe par une fonction Netlify
(`netlify/functions/send-emails.mjs`) pour que la clé API ne soit jamais dans la page.

Dans Netlify → *Site configuration → Environment variables*, ajoutez :

| Variable | Valeur |
|---|---|
| `BREVO_API_KEY` | votre clé API Brevo (*SMTP & API → Clés API*) |
| `BREVO_SENDER_EMAIL` | une adresse expéditrice **validée** dans Brevo (*Expéditeurs & IP*) |
| `BREVO_SENDER_NAME` | (facultatif) nom affiché, « Secret Santa » par défaut |
| `ADMIN_PASSWORD` | un mot de passe à vous, demandé dans l'appli avant l'envoi |

Puis redéployez le site. La fonction n'envoie que des liens vers votre site, et
seulement avec le mot de passe : personne d'autre ne peut utiliser votre compte Brevo.

## Tests

```bash
node -e "const {draw}=require('./draw.js'); console.log(draw(['A','B','C','D'], [['A','B']]))"
```

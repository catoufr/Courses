# Firebase — configuration de l'appli Courses

Projet : `courses-famille-941f1` (offre gratuite « Spark », sans carte bancaire).

## Règles Firestore (onglet « Règles » de Firestore Database)

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /foyers/{code}/{col}/{doc} {
      allow read, write: if request.auth != null && code.size() >= 10;
    }
  }
}
```

Principe : chaque foyer est un chemin `foyers/<code>/…`. Il faut être connecté (connexion anonyme, sans compte) **et** connaître le code
(10 caractères) pour lire ou écrire. Rien n'est listable depuis la racine : le code joue le rôle de mot de passe.

## Données
Collections par foyer : `stores`, `products`, `lists`, `items`, `tickets`, `history`, `labels`, `meta`.
Les images de tickets ne sont pas synchronisées (Drive à venir).

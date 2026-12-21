//! Challenge archive and restore functionality.
//!
//! Allows challenge creators to archive completed challenges and restore them
//! when needed. Archived challenges persist in storage but are marked with
//! the Archived status.

use soroban_sdk::{Address, Env};

use crate::types::{Challenge, ChallengeStatus, DataKey, Error};
use crate::{bump, extend_instance_ttl, load_challenge, save_challenge};

/// Archive a closed challenge. Only the creator can archive, and only
/// challenges in Closed status can be archived.
///
/// # Errors
/// - [`Error::NotFound`] if the challenge does not exist.
/// - [`Error::CannotArchive`] if the challenge is not in Closed status.
/// - [`Error::AlreadyArchived`] if the challenge is already archived.
///
/// # Authorization
/// Requires authentication from the challenge creator.
pub fn archive_challenge_internal(
    env: &Env,
    challenge_id: u64,
    caller: &Address,
) -> Result<(), Error> {
    caller.require_auth();
    extend_instance_ttl(env);

    let mut challenge = load_challenge(env, challenge_id)?;

    // Only the creator can archive
    if challenge.creator != *caller {
        return Err(Error::CannotArchive);
    }

    // Can only archive closed challenges
    if challenge.status != ChallengeStatus::Closed {
        return Err(Error::CannotArchive);
    }

    // Store the archived challenge
    let archived_key = DataKey::ArchivedChallenge(challenge_id);
    env.storage().persistent().set(&archived_key, &challenge);
    bump(env, &archived_key);

    // Update status to Archived
    challenge.status = ChallengeStatus::Archived;
    save_challenge(env, &challenge);

    Ok(())
}

/// Restore an archived challenge. Only the creator can restore.
///
/// # Errors
/// - [`Error::NotFound`] if the challenge does not exist.
/// - [`Error::CannotRestore`] if the challenge is not in Archived status.
///
/// # Authorization
/// Requires authentication from the challenge creator.
pub fn restore_challenge_internal(
    env: &Env,
    challenge_id: u64,
    caller: &Address,
) -> Result<(), Error> {
    caller.require_auth();
    extend_instance_ttl(env);

    let challenge = load_challenge(env, challenge_id)?;

    // Only the creator can restore
    if challenge.creator != *caller {
        return Err(Error::CannotRestore);
    }

    // Can only restore archived challenges
    if challenge.status != ChallengeStatus::Archived {
        return Err(Error::CannotRestore);
    }

    // Retrieve the archived challenge data
    let archived_key = DataKey::ArchivedChallenge(challenge_id);
    let mut archived_challenge: Challenge = env
        .storage()
        .persistent()
        .get(&archived_key)
        .ok_or(Error::NotFound)?;
    bump(env, &archived_key);

    // Restore status to Closed
    archived_challenge.status = ChallengeStatus::Closed;
    save_challenge(env, &archived_challenge);

    Ok(())
}

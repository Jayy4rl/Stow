//! Additional entry-fee configuration and collection.

use soroban_sdk::{token, Address, Env, Symbol};

use crate::types::{DataKey, EntryFeeState, Error};
use crate::{bump, extend_instance_ttl, load_challenge, ChallengeStatus};

/// Configure the additional fee charged to each participant on joining.
pub fn set(env: &Env, creator: Address, challenge_id: u64, amount: i128) -> Result<(), Error> {
    extend_instance_ttl(env);
    creator.require_auth();

    let challenge = load_challenge(env, challenge_id)?;
    if challenge.creator != creator {
        return Err(Error::Unauthorized);
    }
    if challenge.status != ChallengeStatus::Open
        || env.ledger().timestamp() >= challenge.config.deadline
    {
        return Err(Error::ChallengeEnded);
    }
    if challenge.participant_count > 0 {
        return Err(Error::InvalidParameters);
    }
    if amount < 0 {
        return Err(Error::InvalidAmount);
    }
    challenge
        .config
        .entry_fee
        .checked_add(amount)
        .ok_or(Error::Overflow)?;

    let key = DataKey::EntryFee(challenge_id);
    let previous: Option<EntryFeeState> = env.storage().persistent().get(&key);
    let total_collected = previous.map(|state| state.total_collected).unwrap_or(0);
    let state = EntryFeeState {
        challenge_id,
        amount,
        accrued: 0,
        total_collected,
        configured_at: env.ledger().timestamp(),
    };
    env.storage().persistent().set(&key, &state);
    bump(env, &key);

    env.events().publish(
        (Symbol::new(env, "EntryFeeSet"), challenge_id),
        (challenge_id, creator, amount, state.configured_at),
    );
    Ok(())
}

/// Collect the configured fee accrued from participants who joined.
pub fn collect(env: &Env, creator: Address, challenge_id: u64) -> Result<i128, Error> {
    extend_instance_ttl(env);
    creator.require_auth();

    let challenge = load_challenge(env, challenge_id)?;
    if challenge.creator != creator {
        return Err(Error::Unauthorized);
    }

    let key = DataKey::EntryFee(challenge_id);
    let mut state: EntryFeeState = env
        .storage()
        .persistent()
        .get(&key)
        .ok_or(Error::EntryFeeNotConfigured)?;
    bump(env, &key);

    let amount = state.accrued;
    state.accrued = 0;
    state.total_collected = state
        .total_collected
        .checked_add(amount)
        .ok_or(Error::Overflow)?;
    env.storage().persistent().set(&key, &state);
    bump(env, &key);

    if amount > 0 {
        token::Client::new(env, &challenge.config.token).transfer(
            &env.current_contract_address(),
            &creator,
            &amount,
        );
    }

    env.events().publish(
        (Symbol::new(env, "EntryFeeCollected"), challenge_id),
        (
            challenge_id,
            creator,
            amount,
            state.total_collected,
            env.ledger().timestamp(),
        ),
    );
    Ok(amount)
}

/// Read the fee configuration and outstanding accrued amount.
pub fn get(env: &Env, challenge_id: u64) -> Option<EntryFeeState> {
    let key = DataKey::EntryFee(challenge_id);
    let state = env.storage().persistent().get(&key);
    if state.is_some() {
        bump(env, &key);
    }
    state
}

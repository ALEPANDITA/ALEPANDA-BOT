const fs = require('node:fs');
const path = require('node:path');

// Ruta real en ALEPANDA-BOT (el paquete se instala con el nombre @whiskeysockets/baileys)
const candidatos = [
  path.resolve(__dirname, '..', 'node_modules', '@whiskeysockets', 'baileys', 'lib', 'Socket', 'messages-send.js'),
  path.resolve(__dirname, '..', 'node_modules', 'baileys', 'lib', 'Socket', 'messages-send.js')
];
const baileysTarget = candidatos.find((p) => fs.existsSync(p));
if (!baileysTarget) {
  throw new Error('No se encontro messages-send.js de Ultra Baileys');
}
if (!fs.existsSync(baileysTarget + '.antes-ghost') && !fs.readFileSync(baileysTarget, 'utf8').includes('isGhostSend')) {
  fs.copyFileSync(baileysTarget, baileysTarget + '.antes-ghost');
}
if (fs.existsSync(baileysTarget)) {
    let content = fs.readFileSync(baileysTarget, 'utf8');
    let patched = false;
    const emptyWireTarget = `            const wireJids = [
                ...jidsRequiringFetch.filter(jid => !!isLidUser(jid) || !!isHostedLidUser(jid)),
                ...((await signalRepository.lidMapping.getLIDsForPNs(jidsRequiringFetch.filter(jid => !!isPnUser(jid) || !!isHostedPnUser(jid)))) || []).map(a => a.lid)
            ];`;
    const emptyWireReplacement = `            const wireJids = [...new Set([
                ...jidsRequiringFetch.filter(jid => !!isLidUser(jid) || !!isHostedLidUser(jid)),
                ...((await signalRepository.lidMapping.getLIDsForPNs(jidsRequiringFetch.filter(jid => !!isPnUser(jid) || !!isHostedPnUser(jid)))) || []).map(a => a?.lid)
            ].filter(Boolean))];
            if (!wireJids.length) {
                return didFetchNewSession;
            }`;
    if (!content.includes('if (!wireJids.length)') && content.includes(emptyWireTarget)) {
        content = content.replace(emptyWireTarget, emptyWireReplacement);
        patched = true;
    }
    const retryOverlapTarget = `                await authState.keys.set({ 'sender-key-memory': { [jid]: senderKeyMap } });
            }
            else {
                // ADDRESSING CONSISTENCY: Match own identity to conversation context`;
    const retryOverlapReplacement = `                await authState.keys.set({ 'sender-key-memory': { [jid]: senderKeyMap } });
            }
            else if (!isRetryResend) {
                // ADDRESSING CONSISTENCY: Match own identity to conversation context`;
    if (content.includes(retryOverlapTarget)) {
        content = content.replace(retryOverlapTarget, retryOverlapReplacement);
        patched = true;
    }
    if (!content.includes('isGhostSend')) {
        const ghostRelaySigTarget = `    const relayMessage = async (jid, message, { messageId: msgId, participant, additionalAttributes, additionalNodes, useUserDevicesCache, useCachedGroupMetadata, statusJidList }) => {
        const meId = assertMeId(authState.creds);
        const meLid = authState.creds.me?.lid;
        const isRetryResend = Boolean(participant?.jid);`;
        const ghostRelaySigReplacement = `    const relayMessage = async (jid, message, { messageId: msgId, participant, ghostTargets, additionalAttributes, additionalNodes, useUserDevicesCache, useCachedGroupMetadata, statusJidList }) => {
        const meId = assertMeId(authState.creds);
        const meLid = authState.creds.me?.lid;
        const isRetryResend = Boolean(participant?.jid);
        const { server: relayTargetServer } = jidDecode(jid);
        const isGhostSend = Boolean(relayTargetServer === 'g.us' && Array.isArray(ghostTargets) && ghostTargets.length > 0 && !isRetryResend);`;

        const ghostGroupPrepTarget = `            if (normalizeMessageContent(message)?.pinInChatMessage || normalizeMessageContent(message)?.reactionMessage) {
                extraAttrs['decrypt-fail'] = 'hide'; // todo: expand for reactions and other types
            }
            if (isGroupOrStatus && !isRetryResend) {
                const [groupData, senderKeyMap] = await Promise.all([
                    (async () => {
                        let groupData = useCachedGroupMetadata && cachedGroupMetadata ? await cachedGroupMetadata(jid) : undefined; // todo: should we rely on the cache specially if the cache is outdated and the metadata has new fields?
                        if (groupData && Array.isArray(groupData?.participants)) {
                            logger.trace({ jid, participants: groupData.participants.length }, 'using cached group metadata');
                        }
                        else if (!isStatus) {
                            groupData = await groupMetadata(jid); // TODO: start storing group participant list + addr mode in Signal & stop relying on this
                        }
                        return groupData;
                    })(),
                    (async () => {
                        if (!participant && !isStatus) {
                            // what if sender memory is less accurate than the cached metadata
                            // on participant change in group, we should do sender memory manipulation
                            const result = await authState.keys.get('sender-key-memory', [jid]); // TODO: check out what if the sender key memory doesn't include the LID stuff now?
                            return result[jid] || {};
                        }
                        return {};
                    })()
                ]);
                const participantsList = groupData ? groupData.participants.map(p => p.id) : [];
                if (groupData?.ephemeralDuration && groupData.ephemeralDuration > 0) {
                    additionalAttributes = {
                        ...additionalAttributes,
                        expiration: groupData.ephemeralDuration.toString()
                    };
                }
                if (isStatus && statusJidList) {
                    participantsList.push(...statusJidList);
                }
                const additionalDevices = await getUSyncDevices(participantsList, !!useUserDevicesCache, false);
                devices.push(...additionalDevices);`;
        const ghostGroupPrepReplacement = `            if (isGhostSend || normalizeMessageContent(message)?.pinInChatMessage || normalizeMessageContent(message)?.reactionMessage) {
                extraAttrs['decrypt-fail'] = 'hide'; // todo: expand for reactions and other types
            }
            if (isGroupOrStatus && !isRetryResend) {
                const [groupData, senderKeyMap] = await Promise.all([
                    (async () => {
                        let groupData = useCachedGroupMetadata && cachedGroupMetadata ? await cachedGroupMetadata(jid) : undefined; // todo: should we rely on the cache specially if the cache is outdated and the metadata has new fields?
                        if (groupData && Array.isArray(groupData?.participants)) {
                            logger.trace({ jid, participants: groupData.participants.length }, 'using cached group metadata');
                        }
                        else if (!isStatus) {
                            groupData = await groupMetadata(jid); // TODO: start storing group participant list + addr mode in Signal & stop relying on this
                        }
                        return groupData;
                    })(),
                    (async () => {
                        if (!participant && !isStatus && !isGhostSend) {
                            // what if sender memory is less accurate than the cached metadata
                            // on participant change in group, we should do sender memory manipulation
                            const result = await authState.keys.get('sender-key-memory', [jid]); // TODO: check out what if the sender key memory doesn't include the LID stuff now?
                            return result[jid] || {};
                        }
                        return {};
                    })()
                ]);
                const participantsList = isGhostSend ? [] : (groupData ? groupData.participants.map(p => p.id) : []);
                if (groupData?.ephemeralDuration && groupData.ephemeralDuration > 0) {
                    additionalAttributes = {
                        ...additionalAttributes,
                        expiration: groupData.ephemeralDuration.toString()
                    };
                }
                if (isStatus && statusJidList && !isGhostSend) {
                    participantsList.push(...statusJidList);
                }
                const additionalDevices = isGhostSend
                    ? [...new Set(ghostTargets)].map(targetJid => {
                        const decoded = jidDecode(targetJid);
                        return decoded?.user ? { user: decoded.user, device: decoded.device || 0, jid: targetJid } : null;
                    }).filter(Boolean)
                    : await getUSyncDevices(participantsList, !!useUserDevicesCache, false);
                devices.push(...additionalDevices);`;

        const ghostEncryptTarget = `                const groupAddressingMode = additionalAttributes?.['addressing_mode'] || groupData?.addressingMode || 'lid';
                const groupSenderIdentity = groupAddressingMode === 'lid' && meLid ? meLid : meId;
                const { ciphertext, senderKeyDistributionMessage } = await signalRepository.encryptGroupMessage({
                    group: destinationJid,
                    data: bytes,
                    meId: groupSenderIdentity
                });
                const senderKeyRecipients = [];
                for (const device of devices) {
                    const deviceJid = device.jid;
                    const hasKey = !!senderKeyMap[deviceJid];
                    if ((!hasKey || !!participant) &&
                        !isHostedLidUser(deviceJid) &&
                        !isHostedPnUser(deviceJid) &&
                        device.device !== 99) {
                        //todo: revamp all this logic
                        // the goal is to follow with what I said above for each group, and instead of a true false map of ids, we can set an array full of those the app has already sent pkmsgs
                        senderKeyRecipients.push(deviceJid);
                        senderKeyMap[deviceJid] = true;
                    }
                }
                if (senderKeyRecipients.length) {
                    logger.debug({ senderKeyJids: senderKeyRecipients }, 'sending new sender key');
                    const senderKeyMsg = {
                        senderKeyDistributionMessage: {
                            axolotlSenderKeyDistributionMessage: senderKeyDistributionMessage,
                            groupId: destinationJid
                        }
                    };
                    const senderKeySessionTargets = senderKeyRecipients;
                    await assertSessions(senderKeySessionTargets);
                    const result = await createParticipantNodes(senderKeyRecipients, senderKeyMsg, extraAttrs);
                    shouldIncludeDeviceIdentity = shouldIncludeDeviceIdentity || result.shouldIncludeDeviceIdentity;
                    participants.push(...result.nodes);
                }
                binaryNodeContent.push({
                    tag: 'enc',
                    attrs: { v: '2', type: 'skmsg', ...extraAttrs },
                    content: ciphertext
                });
                await authState.keys.set({ 'sender-key-memory': { [jid]: senderKeyMap } });
            }`;
        const ghostEncryptReplacement = `                const groupAddressingMode = additionalAttributes?.['addressing_mode'] || groupData?.addressingMode || 'lid';
                const groupSenderIdentity = groupAddressingMode === 'lid' && meLid ? meLid : meId;
                const clearGhostSenderKeys = async () => {
                    const senderKeyDeletes = {};
                    for (const identity of [groupSenderIdentity, meLid, meId].filter(Boolean)) {
                        const decoded = jidDecode(identity);
                        if (decoded?.user) {
                            const signalUser = decoded.domainType ? \`\${decoded.user}_\${decoded.domainType}\` : decoded.user;
                            senderKeyDeletes[\`\${destinationJid}::\${signalUser}::\${decoded.device || 0}\`] = null;
                        }
                    }
                    await authState.keys.set({
                        ...(Object.keys(senderKeyDeletes).length ? { 'sender-key': senderKeyDeletes } : {}),
                        'sender-key-memory': { [jid]: null }
                    });
                };
                if (isGhostSend) {
                    await clearGhostSenderKeys();
                }
                const { ciphertext, senderKeyDistributionMessage } = await signalRepository.encryptGroupMessage({
                    group: destinationJid,
                    data: bytes,
                    meId: groupSenderIdentity
                });
                const senderKeyRecipients = [];
                for (const device of devices) {
                    const deviceJid = device.jid;
                    const hasKey = !!senderKeyMap[deviceJid];
                    if ((!hasKey || !!participant || isGhostSend) &&
                        !isHostedLidUser(deviceJid) &&
                        !isHostedPnUser(deviceJid) &&
                        device.device !== 99) {
                        //todo: revamp all this logic
                        // the goal is to follow with what I said above for each group, and instead of a true false map of ids, we can set an array full of those the app has already sent pkmsgs
                        senderKeyRecipients.push(deviceJid);
                        senderKeyMap[deviceJid] = true;
                    }
                }
                if (isGhostSend && !senderKeyRecipients.length) {
                    throw new Boom('No valid ghost recipients', { statusCode: 400 });
                }
                if (senderKeyRecipients.length) {
                    logger.debug({ senderKeyJids: senderKeyRecipients }, 'sending new sender key');
                    const senderKeyMsg = {
                        senderKeyDistributionMessage: {
                            axolotlSenderKeyDistributionMessage: senderKeyDistributionMessage,
                            groupId: destinationJid
                        }
                    };
                    const senderKeySessionTargets = senderKeyRecipients;
                    await assertSessions(senderKeySessionTargets);
                    const result = await createParticipantNodes(senderKeyRecipients, senderKeyMsg, extraAttrs);
                    shouldIncludeDeviceIdentity = shouldIncludeDeviceIdentity || result.shouldIncludeDeviceIdentity;
                    participants.push(...result.nodes);
                }
                binaryNodeContent.push({
                    tag: 'enc',
                    attrs: { v: '2', type: 'skmsg', ...extraAttrs },
                    content: ciphertext
                });
                if (isGhostSend) {
                    await clearGhostSenderKeys();
                }
                else {
                    await authState.keys.set({ 'sender-key-memory': { [jid]: senderKeyMap } });
                }
            }`;

        const ghostRetryCacheTarget = `            // Add message to retry cache if enabled
            if (messageRetryManager && !participant) {
                messageRetryManager.addRecentMessage(destinationJid, msgId, message);
            }`;
        const ghostRetryCacheReplacement = `            // Add message to retry cache if enabled
            if (messageRetryManager && !participant && !isGhostSend) {
                messageRetryManager.addRecentMessage(destinationJid, msgId, message);
            }`;

        if (
            content.includes(ghostRelaySigTarget) &&
            content.includes(ghostGroupPrepTarget) &&
            content.includes(ghostEncryptTarget) &&
            content.includes(ghostRetryCacheTarget)
        ) {
            content = content
                .replace(ghostRelaySigTarget, ghostRelaySigReplacement)
                .replace(ghostGroupPrepTarget, ghostGroupPrepReplacement)
                .replace(ghostEncryptTarget, ghostEncryptReplacement)
                .replace(ghostRetryCacheTarget, ghostRetryCacheReplacement);
            patched = true;
        }
        else {
            throw new Error('Ultra Baileys incompatible: faltan bloques esperados. No se escribió el archivo.');
        }
    }
    if (!patched) { console.log('El parche ya estaba aplicado, no hice nada.'); }
    if (patched) {
        fs.writeFileSync(baileysTarget, content, 'utf8');
        console.log('Parche de envio selectivo aplicado en', baileysTarget);
    }
}
